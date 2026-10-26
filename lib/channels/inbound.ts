import {
  enrichLeadProfile,
  enrichMemberProfile,
  needsProfileRefresh,
} from '@/lib/channels/contact-profile'
import { preferHumanDisplayName } from '@/lib/channels/display-handle'
import { recordArchiveActivity } from '@/lib/channels/archive-activity'
import {
  appendArchiveMessages,
  emptyMessageArchive,
  getMessageArchive,
} from '@/lib/channels/message-archive'
import { createId } from '@/lib/ids'
import { getKv } from '@/lib/kv'
import { logger } from '@/lib/logger'
import { nowIso } from '@/lib/schemas'
import {
  getLead,
  getMember,
  getMemberByHandle,
  keys,
  listActiveListenersByGroup,
  saveLead,
  saveMember,
} from '@/lib/repos'
import { deriveInboxStatus, inboxThreadLabel } from '@/lib/channels/inbox-status'
import { cancelQueuedSendsForLead } from '@/lib/schedule/cancel-send'
import { sameTextRecently } from '@/lib/schedule/engaged-nudge'
import {
  resolveThreadLabelAfterInbound,
  resolveThreadLabelAfterOutbound,
} from '@/lib/inbox/classify-reply'
import { indexSystemDmAliases, resolveSystemInitiatedLead } from '@/lib/channels/system-dm'
import { tryArchiveWassenderChat } from '@/lib/channels/wassender-client'
import { jidToHandle } from '@/lib/channels/wassender-parse'
import type { DeliveryStatus, ParsedInboundMessage, ParsedWebhookEvent } from '@/lib/channels/types'
import type { GroupMember, Lead, Listener, ThreadMessage } from '@/lib/schemas'

type MessageAnchor = { kind: 'member' | 'lead'; id: string }

export type IngestResult = {
  accepted: boolean
  duplicate?: boolean
  ignored?: boolean
  reason?: string
  /** Member ids to re-evaluate after the webhook responds (use Next `after()`). */
  pendingLiveEvaluateMemberIds?: string[]
  /** Lead id to refresh queued reply after the webhook responds. */
  pendingQueuedReplyRefreshLeadId?: string
}

export async function ingestWebhookEvent(
  channel: 'whatsapp' | 'telegram',
  event: ParsedWebhookEvent,
): Promise<IngestResult> {
  logger.info('webhook.ingest', 'event received', {
    channel,
    kind: event.kind,
    externalId:
      event.kind === 'inbound'
        ? event.message.externalId
        : event.kind === 'deleted' || event.kind === 'sent' || event.kind === 'receipt'
          ? event.externalId
          : undefined,
    groupId: event.kind === 'inbound' ? event.message.groupId : undefined,
    isDirect: event.kind === 'inbound' ? event.message.isDirect : undefined,
  })

  if (event.kind === 'inbound') {
    return ingestInboundMessage(channel, event.message)
  }
  if (event.kind === 'deleted') {
    const ids = [event.externalId, ...(event.alternateIds ?? [])]
    const marked = await markDeleted(channel, ids)
    logger.info('webhook.ingest', marked ? 'deleted message marked' : 'drop — delete with no anchor', {
      channel,
      externalId: event.externalId,
      accepted: marked,
    })
    return { accepted: marked, ignored: !marked, reason: marked ? 'deleted_marked' : 'delete_no_anchor' }
  }
  if (event.kind === 'receipt' || event.kind === 'sent') {
    // System outbounds: update ticks when we already anchored the id.
    const status: DeliveryStatus = event.kind === 'sent' ? 'sent' : event.status
    const candidateIds = [
      event.externalId,
      ...('alternateIds' in event && event.alternateIds ? event.alternateIds : []),
    ]
    const updated = await markDelivery(channel, candidateIds, status)
    if (updated) {
      logger.info('webhook.ingest', `${event.kind} status applied`, {
        channel,
        externalId: event.externalId,
        status,
        accepted: true,
      })
      return { accepted: true, reason: `${event.kind}_applied` }
    }
    // Phone send into an existing SignalRoom thread — mirror as sender "me".
    if (event.kind === 'sent') {
      const phone = await ingestPhoneOutbound(channel, event)
      if (phone.accepted || phone.duplicate) return phone
    }
    logger.info('webhook.ingest', `drop — ${event.kind} with no system anchor`, {
      channel,
      externalId: event.externalId,
      status,
      accepted: false,
    })
    return {
      accepted: false,
      ignored: true,
      reason: `${event.kind}_no_anchor`,
    }
  }
  logger.info('webhook.ingest', 'drop — unknown event kind', { channel })
  return { accepted: false, ignored: true, reason: 'unknown_kind' }
}

/**
 * Hot path: gate first (no Redis dedupe / writes), then dedupe, then persist.
 * - Group traffic with no active listener → drop
 * - Personal DMs we did not initiate → drop
 */
export type IngestOptions = {
  /** Backfill/sync path — demote per-message logs to debug; one summary at the caller. */
  quiet?: boolean
}

export async function ingestInboundMessage(
  channel: 'whatsapp' | 'telegram',
  message: ParsedInboundMessage,
  options?: IngestOptions,
): Promise<IngestResult> {
  const quiet = options?.quiet === true
  const log = quiet ? logger.debug.bind(logger) : logger.info.bind(logger)

  if (message.isDirect) {
    return ingestDirectReply(channel, message)
  }

  const listeners = await listActiveListenersByGroup(channel, message.groupId)
  if (listeners.length === 0) {
    log('webhook.inbound', 'drop — no active listener for group', {
      channel,
      groupId: message.groupId,
      externalId: message.externalId,
      senderId: jidToHandle(message.senderId),
      reason: 'no_active_listener',
    })
    return { accepted: false, ignored: true, reason: 'no_active_listener' }
  }

  if (!(await claimMessage(channel, message.externalId))) {
    // Duplicates are expected under concurrent sync — never info-spam the console.
    logger.debug('webhook.inbound', 'drop — duplicate external id', {
      channel,
      groupId: message.groupId,
      externalId: message.externalId,
      listenerIds: listeners.map((listener) => listener.id),
      reason: 'duplicate',
    })
    return { accepted: false, duplicate: true, reason: 'duplicate' }
  }

  const storedUnder: Array<{ listenerId: string; slug: string; memberId: string }> = []
  let anchored = false
  for (const listener of listeners) {
    const memberId = await upsertGroupMember(listener, message)
    storedUnder.push({ listenerId: listener.id, slug: listener.slug, memberId })
    if (!anchored) {
      await rememberAnchor(channel, message.externalId, { kind: 'member', id: memberId })
      anchored = true
    }
    // Today/week counters from the webhook itself (works even if blob archive write fails).
    void recordArchiveActivity(listener.id, [
      {
        id: message.externalId,
        senderId: jidToHandle(message.senderId),
        senderName: message.senderName,
        text: message.text,
        sentAt: message.sentAt,
      },
    ]).catch(() => undefined)
    // Searchable archive (Telegram history + WhatsApp live) — best-effort.
    void appendLiveMessageToArchive(listener, message).catch(() => undefined)
  }
  // Live path only (not quiet backfill): hand member ids to the route so it can
  // schedule evaluate via Next `after()` — never block Wasender's webhook ACK.
  const pendingLiveEvaluateMemberIds = quiet
    ? undefined
    : [...new Set(storedUnder.map((row) => row.memberId))]
  log('webhook.inbound', 'stored group message', {
    channel,
    groupId: message.groupId,
    externalId: message.externalId,
    senderId: jidToHandle(message.senderId),
    textPreview: message.text.slice(0, 80),
    listenerCount: listeners.length,
    storedUnder,
    reason: 'stored_group',
    liveEvaluateQueued: Boolean(pendingLiveEvaluateMemberIds?.length),
  })
  return {
    accepted: true,
    duplicate: false,
    reason: 'stored_group',
    ...(pendingLiveEvaluateMemberIds?.length
      ? { pendingLiveEvaluateMemberIds }
      : {}),
  }
}

async function upsertGroupMember(listener: Listener, message: ParsedInboundMessage): Promise<string> {
  const existing = await getMemberByHandle(listener.id, message.senderId)
  const inbound = {
    id: message.externalId,
    text: message.text,
    time: message.sentAt,
    direction: 'received' as const,
    isLeadSignal: false,
  }
  if (existing) {
    const blockedRole = Boolean(
      existing.isBot || (listener.avoidAdmins && existing.isAdmin),
    )
    const next: GroupMember = {
      ...existing,
      name: preferHumanDisplayName(existing.name, message.senderName),
      lastActiveAt: message.sentAt,
      messagesCount: existing.messagesCount + 1,
      lastSnippet: snippet(message.text, existing),
      messages: [...existing.messages, inbound].slice(-40),
      ...(blockedRole
        ? {
            status: 'excluded' as const,
            aiMindCategory: 'excluded' as const,
            aiMindThought: '',
            reasoning: existing.isBot
              ? 'Bot / helper account — not a human lead.'
              : 'Skipped for outreach because avoidAdmins is enabled.',
            inMind: false,
            needsMindReview: false,
          }
        : existing.inboxLeadId || existing.status === 'reached-out'
          ? {}
          : {
              // Flag for UI “Evaluating…” — live-eval after() clears it.
              needsMindReview: true,
            }),
    }
    await saveMember(next)
    logger.debug('webhook.inbound', 'updated existing member', {
      listenerId: listener.id,
      slug: listener.slug,
      memberId: existing.id,
      messagesCount: next.messagesCount,
      blockedRole,
    })
    // Group posts for already-outreached members enrich inbox context in
    // evaluateLiveGroupSpeaker — do NOT append them into the 1:1 thread.
    if (needsProfileRefresh(next)) {
      void enrichMemberProfile(next, listener.channel).catch(() => undefined)
    }
    return existing.id
  }
  const created: GroupMember = {
    id: createId('mem'),
    workspaceId: listener.workspaceId,
    listenerId: listener.id,
    channelUserId: message.senderId,
    name: message.senderName,
    company: '',
    messagesCount: 1,
    lastActiveAt: message.sentAt,
    status: 'passive',
    aiMindCategory: 'passive',
    aiMindThought: '',
    inMind: false,
    needsMindReview: true,
    lastSnippet: message.text.slice(0, 280),
    reasoning: 'Webhook history stored — agent evaluates and adds to Mind.',
    messages: [inbound],
  }
  await saveMember(created)
  void enrichMemberProfile(created, listener.channel).catch(() => undefined)
  logger.debug('webhook.inbound', 'created member from first message', {
    listenerId: listener.id,
    slug: listener.slug,
    memberId: created.id,
    senderId: jidToHandle(message.senderId),
  })
  return created.id
}

async function ingestDirectReply(
  channel: 'whatsapp' | 'telegram',
  message: ParsedInboundMessage,
): Promise<IngestResult> {
  const handle = jidToHandle(message.senderId)
  // Only SignalRoom-sent 1:1s count. Phone "me" chats never open the inbox.
  const lead = await resolveSystemInitiatedLead(channel, handle)
  if (!lead) {
    logger.info('webhook.inbound', 'drop — personal message not initiated by SignalRoom', {
      channel,
      senderId: handle,
      externalId: message.externalId,
      reason: 'dm_not_system_initiated',
    })
    return { accepted: false, ignored: true, reason: 'dm_not_system_initiated' }
  }

  if (!(await claimMessage(channel, message.externalId))) {
    logger.info('webhook.inbound', 'drop — duplicate DM external id', {
      channel,
      senderId: handle,
      externalId: message.externalId,
      leadId: lead.id,
      listenerId: lead.listenerId,
      reason: 'duplicate',
    })
    return { accepted: false, duplicate: true, reason: 'duplicate' }
  }

  await appendLeadMessage(lead.id, {
    id: message.externalId,
    sender: 'lead',
    text: message.text,
    time: message.sentAt,
    ...(message.replyToId ? { replyToId: message.replyToId } : {}),
    ...(message.replyToText ? { replyToText: message.replyToText } : {}),
  })
  await rememberAnchor(channel, message.externalId, { kind: 'lead', id: lead.id })
  if (message.senderAliases && message.senderAliases.length > 0) {
    await indexSystemDmAliases(channel, lead.id, message.senderAliases)
  }
  if (needsProfileRefresh(lead)) {
    void enrichLeadProfile(lead).catch(() => undefined)
  }
  // Replies un-archive on the phone — tuck outreach chats back so they stay out of the main list.
  if (channel === 'whatsapp') {
    void tryArchiveWassenderChat(handle).catch(() => undefined)
  }
  logger.info('webhook.inbound', 'stored personal reply under system-initiated lead', {
    channel,
    senderId: handle,
    externalId: message.externalId,
    leadId: lead.id,
    listenerId: lead.listenerId,
    textPreview: message.text.slice(0, 80),
    reason: 'stored_dm',
    queuedReplyRefreshPending: true,
  })
  // Queued-reply rewrite (LLM) runs after the webhook ACK via Next `after()`.
  return {
    accepted: true,
    duplicate: false,
    reason: 'stored_dm',
    pendingQueuedReplyRefreshLeadId: lead.id,
  }
}

/**
 * Mirror a WhatsApp phone send into an existing SignalRoom-initiated thread.
 * Never opens new DMs — only threads we already started (same gate as inbound replies).
 */
async function ingestPhoneOutbound(
  channel: 'whatsapp' | 'telegram',
  event: Extract<ParsedWebhookEvent, { kind: 'sent' }>,
): Promise<IngestResult> {
  const text = event.text?.trim() ?? ''
  if (!text) {
    return { accepted: false, ignored: true, reason: 'phone_sent_empty' }
  }
  const handle = jidToHandle(event.to)
  if (!handle) {
    return { accepted: false, ignored: true, reason: 'phone_sent_no_to' }
  }
  const lead = await resolveSystemInitiatedLead(channel, handle)
  if (!lead) {
    return { accepted: false, ignored: true, reason: 'phone_sent_not_system_initiated' }
  }
  if (!(await claimMessage(channel, event.externalId))) {
    return { accepted: false, duplicate: true, reason: 'duplicate' }
  }
  // Wasender echoes our own send with a different id. That is not a second message.
  if (sameTextRecently(lead, text, 30 * 60 * 1000, Date.parse(event.sentAt) || Date.now())) {
    return { accepted: false, duplicate: true, reason: 'echo_of_system_send' }
  }
  await appendLeadMessage(lead.id, {
    id: event.externalId,
    sender: 'me',
    text,
    time: event.sentAt,
    status: 'sent',
    ...(event.replyToId ? { replyToId: event.replyToId } : {}),
    ...(event.replyToText ? { replyToText: event.replyToText } : {}),
  })
  await rememberAnchor(channel, event.externalId, { kind: 'lead', id: lead.id })
  for (const alt of event.alternateIds ?? []) {
    if (alt.trim()) await rememberAnchor(channel, alt.trim(), { kind: 'lead', id: lead.id })
  }
  logger.info('webhook.ingest', 'stored phone outbound under system-initiated lead', {
    channel,
    to: handle,
    externalId: event.externalId,
    leadId: lead.id,
    textPreview: text.slice(0, 80),
    reason: 'stored_phone_dm',
  })
  return { accepted: true, reason: 'stored_phone_dm' }
}

async function claimMessage(channel: 'whatsapp' | 'telegram', externalId: string): Promise<boolean> {
  const first = await getKv().set(keys.webhookDedupe(channel, externalId), 1, {
    nx: true,
    ex: 60 * 60 * 24 * 3,
  })
  return Boolean(first)
}

async function markDeleted(channel: 'whatsapp' | 'telegram', ids: string[]): Promise<boolean> {
  const deletedAt = nowIso()
  const unique = [...new Set(ids.map((id) => id.trim()).filter(Boolean))]
  const leadIds = new Set<string>()
  let marked = false
  for (const externalId of unique) {
    const anchor = await readAnchor(channel, externalId)
    if (!anchor) continue
    if (anchor.kind === 'member') {
      const members = await membersMaybe(anchor.id)
      if (!members) continue
      await saveMember({
        ...members,
        messages: members.messages.map((item) =>
          item.id === externalId ? { ...item, deletedAt } : item,
        ),
      })
      if (members.inboxLeadId) {
        await patchLeadMessage(members.inboxLeadId, externalId, { deletedAt })
        leadIds.add(members.inboxLeadId)
      }
      marked = true
      continue
    }
    await patchLeadMessage(anchor.id, externalId, { deletedAt })
    leadIds.add(anchor.id)
    marked = true
  }
  for (const leadId of leadIds) {
    const lead = await getLead(leadId)
    if (!lead) continue
    const revokedOurs = lead.messages.some(
      (row) =>
        unique.includes(row.id) &&
        row.deletedAt &&
        (row.sender === 'agent' || row.sender === 'me'),
    )
    if (!revokedOurs) continue
    await cancelQueuedSendsForLead(
      lead,
      'Deleted on WhatsApp — queued send stopped',
    )
  }
  return marked
}

async function markDelivery(
  channel: 'whatsapp' | 'telegram',
  candidateIds: string[],
  status: DeliveryStatus,
): Promise<boolean> {
  const ids = [...new Set(candidateIds.map((id) => id.trim()).filter(Boolean))]
  if (ids.length === 0) return false
  let anchor: MessageAnchor | null = null
  for (const id of ids) {
    anchor = await readAnchor(channel, id)
    if (anchor) break
  }
  if (!anchor) return false
  const idSet = new Set(ids)
  if (anchor.kind === 'member') {
    const member = await membersMaybe(anchor.id)
    if (!member) return false
    await saveMember({
      ...member,
      messages: member.messages.map((item) =>
        idSet.has(item.id) ? { ...item, deliveryStatus: status } : item,
      ),
    })
    if (member.inboxLeadId) {
      await patchLeadMessageMatching(member.inboxLeadId, ids, { status })
    }
    return true
  }
  await patchLeadMessageMatching(anchor.id, ids, { status })
  return true
}

async function appendLeadMessage(leadId: string, message: ThreadMessage): Promise<void> {
  const lead = await getLead(leadId)
  if (!lead) return
  const messages = [...lead.messages, message].slice(-80)
  const inboxStatus = deriveInboxStatus(messages)
  const fallbackLabel = inboxThreadLabel(inboxStatus)
  const labeled =
    message.sender === 'lead'
      ? resolveThreadLabelAfterInbound({
          previousLabel: lead.threadLabel,
          fallbackLabel,
          replyText: message.text,
        })
      : {
          threadLabel: resolveThreadLabelAfterOutbound({
            previousLabel: lead.threadLabel,
            fallbackLabel,
          }),
        }
  const staleOutreachDraft =
    message.sender === 'lead' &&
    Boolean(lead.currentDraft.trim()) &&
    lead.messages.some(
      (item) => item.sender === 'agent' && item.text.trim() === lead.currentDraft.trim(),
    )
  const next: Lead = {
    ...lead,
    preview: message.text.slice(0, 180),
    timestamp: message.time,
    unread: message.sender === 'lead',
    inboxStatus,
    threadLabel: labeled.threadLabel,
    ...(labeled.flaggedAsHot !== undefined ? { flaggedAsHot: labeled.flaggedAsHot } : {}),
    // Don't keep the first-DM copy as a "reply" draft after they answered.
    ...(staleOutreachDraft ? { currentDraft: '' } : {}),
    messages,
  }
  await saveLead(next)
}

async function patchLeadMessage(
  leadId: string,
  messageId: string,
  patch: Partial<ThreadMessage>,
): Promise<void> {
  await patchLeadMessageMatching(leadId, [messageId], patch)
}

async function patchLeadMessageMatching(
  leadId: string,
  messageIds: string[],
  patch: Partial<ThreadMessage>,
): Promise<void> {
  const lead = await getLead(leadId)
  if (!lead) return
  const idSet = new Set(messageIds.filter(Boolean))
  await saveLead({
    ...lead,
    messages: lead.messages.map((item) => (idSet.has(item.id) ? { ...item, ...patch } : item)),
  })
}

async function rememberAnchor(
  channel: 'whatsapp' | 'telegram',
  messageId: string,
  anchor: MessageAnchor,
): Promise<void> {
  await getKv().set(keys.messageAnchor(channel, messageId), anchor, { ex: 60 * 60 * 24 * 14 })
}

async function readAnchor(
  channel: 'whatsapp' | 'telegram',
  messageId: string,
): Promise<MessageAnchor | null> {
  const raw = await getKv().get(keys.messageAnchor(channel, messageId))
  if (!raw || typeof raw !== 'object') return null
  const record = raw as { kind?: unknown; id?: unknown }
  if ((record.kind !== 'member' && record.kind !== 'lead') || typeof record.id !== 'string') {
    return null
  }
  return { kind: record.kind, id: record.id }
}

async function membersMaybe(id: string): Promise<GroupMember | null> {
  return getMember(id)
}

function snippet(text: string, existing: GroupMember): string {
  return text.slice(0, 280) || existing.lastSnippet
}

async function appendLiveMessageToArchive(
  listener: Listener,
  message: ParsedInboundMessage,
): Promise<void> {
  if (!listener.groupId) return
  const existing =
    (await getMessageArchive(listener.id)) ??
    emptyMessageArchive({
      listenerId: listener.id,
      workspaceId: listener.workspaceId,
      channel: listener.channel,
      groupId: listener.groupId,
    })
  const telegramMsgId = Number(message.externalId.split('_').pop())
  await appendArchiveMessages(
    existing,
    [
      {
        id: message.externalId,
        ...(Number.isFinite(telegramMsgId) ? { telegramMsgId } : {}),
        senderId: jidToHandle(message.senderId),
        senderName: message.senderName,
        text: message.text,
        sentAt: message.sentAt,
      },
    ],
    // Activity already recorded in ingestInboundMessage — avoid double-count.
    { skipActivity: true },
  )
}

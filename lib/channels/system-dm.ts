import { getKv } from '@/lib/kv'
import { getLead, getLeadByHandle, keys, saveLead } from '@/lib/repos'
import { deriveInboxStatus, inboxThreadLabel } from '@/lib/channels/inbox-status'
import { resolveThreadLabelAfterOutbound } from '@/lib/inbox/classify-reply'
import { jidToHandle } from '@/lib/channels/wassender-parse'
import { nowIso, type Lead, type ThreadMessage } from '@/lib/schemas'

/** True when the thread has at least one SignalRoom-sent 1:1 (not phone "me", not system badges). */
export function wasInitiatedBySystem(lead: Lead): boolean {
  return lead.messages.some((item) => item.sender === 'agent')
}

export async function hasSystemInitiatedDm(
  channel: Lead['channel'],
  handle: string,
): Promise<boolean> {
  const id = await getKv().get(keys.systemDmInitiated(channel, jidToHandle(handle)))
  return typeof id === 'string' && id.length > 0
}

/**
 * Persist an outbound 1:1 that SignalRoom sent. Call this when the app sends —
 * never from raw WhatsApp `message.sent` webhooks (those include phone sends).
 */
export async function recordSystemDirectSend(input: {
  channel: Lead['channel']
  leadId: string
  externalId: string
  text: string
  sentAt?: string
  status?: ThreadMessage['status']
  /** Optional LID / alternate handles to index with the phone. */
  aliases?: string[]
  /** Extra message ids (e.g. Wasender msgId) so delivery receipts can resolve. */
  alternateIds?: string[]
  mediaKind?: ThreadMessage['mediaKind']
  mediaUrl?: string
  mediaFileName?: string
  mediaMimeType?: string
  mediaByteSize?: number
}): Promise<Lead> {
  const lead = await getLead(input.leadId)
  if (!lead) {
    throw new Error(`Lead ${input.leadId} not found for system DM record`)
  }
  const handle = jidToHandle(lead.phone.trim() || lead.handle.trim())
  if (!handle) {
    throw new Error(`Lead ${input.leadId} has no phone/handle for system DM record`)
  }
  const time = input.sentAt ?? nowIso()
  const caption = input.text.trim()
  const outbound: ThreadMessage = {
    id: input.externalId,
    sender: 'agent',
    text: caption,
    time,
    status: input.status ?? 'sent',
    ...(input.mediaKind && input.mediaUrl
      ? {
          mediaKind: input.mediaKind,
          mediaUrl: input.mediaUrl,
          ...(input.mediaFileName ? { mediaFileName: input.mediaFileName } : {}),
          ...(input.mediaMimeType ? { mediaMimeType: input.mediaMimeType } : {}),
          ...(typeof input.mediaByteSize === 'number'
            ? { mediaByteSize: input.mediaByteSize }
            : {}),
        }
      : {}),
  }
  const messages = [...lead.messages, outbound].slice(-80)
  const inboxStatus = deriveInboxStatus(messages)
  const fallbackLabel = inboxThreadLabel(inboxStatus)
  const preview =
    outbound.mediaKind === 'video'
      ? `Video${caption ? `: ${caption}` : ''}`.slice(0, 180)
      : outbound.mediaKind
        ? `${outbound.mediaKind}${caption ? `: ${caption}` : ''}`.slice(0, 180)
        : caption.slice(0, 180)
  const next = await saveLead({
    ...lead,
    // First-DM draft must not linger as a "reply" draft after we actually sent it.
    currentDraft: '',
    preview,
    timestamp: time,
    unread: false,
    inboxStatus,
    threadLabel: resolveThreadLabelAfterOutbound({
      previousLabel: lead.threadLabel,
      fallbackLabel,
    }),
    messages,
    autoReply: undefined,
  })
  const kv = getKv()
  await kv.set(keys.systemDmInitiated(input.channel, handle), next.id)
  for (const alias of input.aliases ?? []) {
    const aliasHandle = jidToHandle(alias)
    if (aliasHandle && aliasHandle !== handle) {
      await kv.set(keys.systemDmInitiated(input.channel, aliasHandle), next.id)
    }
  }
  const anchorIds = [
    ...new Set(
      [input.externalId, ...(input.alternateIds ?? [])].map((id) => id.trim()).filter(Boolean),
    ),
  ]
  for (const messageId of anchorIds) {
    await kv.set(
      keys.messageAnchor(input.channel, messageId),
      { kind: 'lead', id: next.id },
      { ex: 60 * 60 * 24 * 14 },
    )
  }
  return next
}

/** Index alternate handles (WhatsApp LID) so later LID-only webhooks resolve the same lead. */
export async function indexSystemDmAliases(
  channel: Lead['channel'],
  leadId: string,
  aliases: string[],
): Promise<void> {
  if (aliases.length === 0) return
  const kv = getKv()
  for (const alias of aliases) {
    const handle = jidToHandle(alias)
    if (!handle) continue
    await kv.set(keys.systemDmInitiated(channel, handle), leadId)
  }
}

/** Resolve a lead only if SignalRoom initiated the 1:1 (key or agent/system messages). */
export async function resolveSystemInitiatedLead(
  channel: Lead['channel'],
  rawHandle: string,
): Promise<Lead | null> {
  const handle = jidToHandle(rawHandle)
  const kv = getKv()
  const keyedId = await kv.get(keys.systemDmInitiated(channel, handle))
  if (typeof keyedId === 'string') {
    const lead = await getLead(keyedId)
    if (lead) return lead
  }
  const lead = await getLeadByHandle(channel, handle)
  if (!lead || !wasInitiatedBySystem(lead)) return null
  // Backfill index for older agent/system threads.
  await kv.set(keys.systemDmInitiated(channel, handle), lead.id)
  return lead
}

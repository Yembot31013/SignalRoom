import { wasInitiatedBySystem, hasSystemInitiatedDm } from '@/lib/channels/system-dm'
import { jidToHandle } from '@/lib/channels/wassender-parse'
import { extractPhoneCandidates, normalizePhoneHandle } from '@/lib/leads/extract-phone'
import { getLeadByHandle, getListener, listMembers } from '@/lib/repos'
import { listWorkspaceSends } from '@/lib/repos/send-repo'
import { phonesMatch } from '@/lib/search/query-match'
import type { Lead, ScheduledSend } from '@/lib/schemas'

const PENDING = new Set(['queued', 'sending', 'deferred'])

export type ContactSendSummary = {
  sendId: string
  status: string
  purpose: string
  notBefore: string
  bodyPreview: string
}

export type ContactResolution = {
  handle: string
  status: 'unknown' | 'existing_lead' | 'scheduled' | 'already_sent' | 'on_roster'
  leadId?: string
  leadName?: string
  leadApproval?: Lead['leadApproval']
  threadLabel?: Lead['threadLabel']
  inboxStatus?: Lead['inboxStatus']
  flaggedAsHot?: boolean
  /** Present when the number is on this listener’s roster (even with no inbox lead). */
  rosterMemberId?: string
  rosterName?: string
  rosterStatus?: string
  rosterMessagesCount?: number
  systemDmInitiated: boolean
  pendingSends: ContactSendSummary[]
  sentSends: ContactSendSummary[]
  note: string
}

export type ResolveContactInput = {
  workspaceId: string
  listenerId: string
  phoneOrText: string
  /** Prefer this handle when text yields several candidates. */
  preferredHandle?: string
}

/**
 * Look up a phone/handle against inbox leads + outbound schedule for this listener.
 * Use before opening a referral thread or claiming someone is new / already contacted.
 */
export async function resolveContact(input: ResolveContactInput): Promise<ContactResolution> {
  const listener = await getListener(input.listenerId)
  if (!listener || listener.workspaceId !== input.workspaceId) {
    return emptyResolution('', 'Listener missing — cannot resolve contact.')
  }

  const handle = pickHandle(input.phoneOrText, input.preferredHandle)
  if (!handle) {
    return emptyResolution(
      '',
      'No usable phone/handle found in that text. Ask for a number or WhatsApp contact card.',
    )
  }

  const channel = listener.channel
  const lead = await getLeadByHandle(channel, handle)
  const systemDmInitiated =
    (await hasSystemInitiatedDm(channel, handle)) ||
    Boolean(lead && wasInitiatedBySystem(lead))

  const sends = (await listWorkspaceSends(input.workspaceId))
    .filter((row) => row.listenerId === input.listenerId)
    .filter((row) => handlesMatch(row.to, handle))

  const pendingSends = sends.filter((row) => PENDING.has(row.status)).map(summarizeSend)
  const sentSends = sends.filter((row) => row.status === 'sent').map(summarizeSend)

  if (lead && lead.workspaceId === input.workspaceId) {
    const status = deriveStatus({
      lead,
      pendingSends,
      sentSends,
      systemDmInitiated,
    })
    return {
      handle,
      status,
      leadId: lead.id,
      leadName: lead.name,
      leadApproval: lead.leadApproval,
      threadLabel: lead.threadLabel,
      inboxStatus: lead.inboxStatus,
      flaggedAsHot: lead.flaggedAsHot,
      systemDmInitiated,
      pendingSends,
      sentSends,
      note: buildExistingNote(lead, status, pendingSends, sentSends),
    }
  }

  if (pendingSends.length > 0) {
    return {
      handle,
      status: 'scheduled',
      systemDmInitiated,
      pendingSends,
      sentSends,
      note: `No inbox lead yet, but ${pendingSends.length} outbound send(s) already queued for ${handle}. Do not open a duplicate thread.`,
    }
  }

  if (sentSends.length > 0 || systemDmInitiated) {
    return {
      handle,
      status: 'already_sent',
      systemDmInitiated,
      pendingSends,
      sentSends,
      note: `SignalRoom already reached (or initiated) ${handle}. Check inbox / schedule before drafting again.`,
    }
  }

  const roster = await listMembers(input.listenerId)
  const onRoster = roster.find((member) => phonesMatch(member.channelUserId, handle))
  if (onRoster) {
    return {
      handle,
      status: 'on_roster',
      rosterMemberId: onRoster.id,
      rosterName: onRoster.name,
      rosterStatus: onRoster.status,
      rosterMessagesCount: onRoster.messagesCount,
      systemDmInitiated: false,
      pendingSends: [],
      sentSends: [],
      note: `${handle} is on this listener’s roster (${onRoster.name || handle}, status=${onRoster.status}, ${onRoster.messagesCount} msgs on card) but has no inbox lead yet. Use getMemberHistory / evaluateMember / searchGroupMessages — do not say they are unknown to the system.`,
    }
  }

  return {
    handle,
    status: 'unknown',
    systemDmInitiated: false,
    pendingSends: [],
    sentSends: [],
    note: `${handle} is not on this roster and has no inbox lead — safe to open a referral thread if the share is real.`,
  }
}

export function pickHandle(phoneOrText: string, preferred?: string): string {
  if (preferred?.trim()) {
    const normalized = normalizePhoneHandle(jidToHandle(preferred.trim()))
    if (normalized.length >= 10) return normalized
  }
  const fromText = extractPhoneCandidates(phoneOrText)
  if (fromText[0]) return fromText[0]
  const bare = normalizePhoneHandle(jidToHandle(phoneOrText.trim()))
  if (bare.length >= 10 && bare.length <= 15) return bare
  return ''
}

function handlesMatch(left: string, right: string): boolean {
  const a = normalizePhoneHandle(jidToHandle(left))
  const b = normalizePhoneHandle(jidToHandle(right))
  if (!a || !b) return false
  return a === b || a.endsWith(b) || b.endsWith(a)
}

function summarizeSend(row: ScheduledSend): ContactSendSummary {
  return {
    sendId: row.id,
    status: row.status,
    purpose: row.purpose,
    notBefore: row.notBefore,
    bodyPreview: row.body.slice(0, 120),
  }
}

function deriveStatus(input: {
  lead: Lead
  pendingSends: ContactSendSummary[]
  sentSends: ContactSendSummary[]
  systemDmInitiated: boolean
}): ContactResolution['status'] {
  if (input.pendingSends.length > 0 || input.lead.autoReply?.scheduledAt) {
    return 'scheduled'
  }
  const hasOutbound = input.lead.messages.some(
    (msg) => msg.sender === 'agent' || msg.sender === 'me',
  )
  if (input.sentSends.length > 0 || input.systemDmInitiated || hasOutbound) {
    return 'already_sent'
  }
  return 'existing_lead'
}

function buildExistingNote(
  lead: Lead,
  status: ContactResolution['status'],
  pending: ContactSendSummary[],
  sent: ContactSendSummary[],
): string {
  const name = lead.name || lead.handle || lead.phone
  if (status === 'scheduled') {
    return `Already in inbox as ${name} (${lead.id}) with ${pending.length || 1} send(s) on schedule. Do not duplicate.`
  }
  if (status === 'already_sent') {
    return `Already in inbox as ${name} (${lead.id}) — outreach already went out${sent.length ? ` (${sent.length} sent)` : ''}.`
  }
  return `Already in inbox as ${name} (${lead.id}), approval=${lead.leadApproval}, label=${lead.threadLabel}. Refresh draft on that thread instead of creating another.`
}

function emptyResolution(handle: string, note: string): ContactResolution {
  return {
    handle,
    status: 'unknown',
    systemDmInitiated: false,
    pendingSends: [],
    sentSends: [],
    note,
  }
}

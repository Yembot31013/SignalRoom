import type { Lead, ScheduledSend } from '@/lib/schemas'

/** Unopened threads where the lead spoke last — not Sent waiting, not Got-reply waiting. */
export function isInboxAttentionLead(lead: Pick<Lead, 'inboxStatus' | 'unread' | 'messages'>): boolean {
  if ((lead.inboxStatus ?? 'needs-reply') !== 'needs-reply') return false
  if (!lead.unread) return false
  return lead.messages.some((row) => row.sender === 'lead')
}

export function countInboxAttention(leads: Array<Pick<Lead, 'inboxStatus' | 'unread' | 'messages'>>): number {
  return leads.filter(isInboxAttentionLead).length
}

const QUEUED_STATUSES = new Set(['queued', 'deferred', 'sending'])

export function countQueuedOutbound(
  sends: Array<Pick<ScheduledSend, 'status'>>,
): number {
  return sends.filter((row) => QUEUED_STATUSES.has(row.status)).length
}

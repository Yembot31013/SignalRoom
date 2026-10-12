import type { ThreadMessage } from '@/lib/schemas'

/**
 * Lane from the conversation (not the semantic pill):
 * - sent = only our outbound (incl. follow-ups), no lead reply yet
 * - needs-reply = lead spoke last
 * - got-reply = they replied at least once and we spoke last
 */
export function deriveInboxStatus(
  messages: ThreadMessage[],
): 'sent' | 'got-reply' | 'needs-reply' {
  const active = messages.filter((row) => !row.deletedAt)
  const hasLead = active.some((row) => row.sender === 'lead')
  if (!hasLead) return 'sent'
  const last = active[active.length - 1]
  if (last?.sender === 'lead') return 'needs-reply'
  return 'got-reply'
}

export function inboxThreadLabel(
  status: 'sent' | 'got-reply' | 'needs-reply',
): 'Sent' | 'Got reply' | 'Needs reply' {
  if (status === 'needs-reply') return 'Needs reply'
  if (status === 'got-reply') return 'Got reply'
  return 'Sent'
}

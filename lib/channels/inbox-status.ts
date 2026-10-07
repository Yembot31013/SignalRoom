import type { ThreadMessage } from '@/lib/schemas'

/** sent = only our outbound; needs-reply = last from lead; got-reply = they replied and we spoke last. */
export function deriveInboxStatus(
  messages: ThreadMessage[],
): 'sent' | 'got-reply' | 'needs-reply' {
  const hasLead = messages.some((row) => row.sender === 'lead')
  if (!hasLead) return 'sent'
  const last = messages[messages.length - 1]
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

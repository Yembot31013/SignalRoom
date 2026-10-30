import { classifyLeadReply } from '@/lib/inbox/classify-reply'
import type { Lead, ThreadLabel } from '@/lib/schemas'

/** Labels where we stop drafting and stop delivering. */
export const STOP_OUTREACH_LABELS = new Set<ThreadLabel>([
  'Not interested',
  'Wrong number',
])

/**
 * Decline already on the thread — do not draft, do not queue, do not send.
 * "We'll close your file" is another lap after they already said no.
 */
export function shouldStopOutreach(lead: Lead): boolean {
  if (STOP_OUTREACH_LABELS.has(lead.threadLabel)) return true
  const latest = [...lead.messages]
    .reverse()
    .find((row) => row.sender === 'lead' && !row.deletedAt && row.text.trim())
  if (!latest) return false
  const kind = classifyLeadReply(latest.text)
  return kind === 'not_interested' || kind === 'wrong_number'
}

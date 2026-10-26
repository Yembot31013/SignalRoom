import { firstName } from '@/lib/agent/outreach-voice'
import { readConversation } from '@/lib/inbox/conversation-progress'
import { leadSignalRole } from '@/lib/leads/lead-signal-role'
import type { Lead } from '@/lib/schemas'

const HARD_NO =
  /\b(not interested|stop messaging|don'?t message|do not message|wrong number|no thanks|no thank you|unsubscribe)\b/i

/**
 * They already replied and we still have not put the file on the thread.
 * The next message attaches the pitch. Asking "want me to send it?" is another lap.
 */
export function replyShouldAttachPitch(lead: Lead, pitchReady: boolean): boolean {
  if (!pitchReady) return false
  if (leadSignalRole(lead) === 'shipper') return false
  if (lead.outreachPaused) return false
  const inbound = lead.messages.filter(
    (row) => row.sender === 'lead' && !row.deletedAt && row.text.trim(),
  )
  if (inbound.length === 0) return false
  const latest = inbound[inbound.length - 1]?.text ?? ''
  if (HARD_NO.test(latest)) return false
  const read = readConversation(lead.messages)
  if (read.kind === 'identity' || read.kind === 'stalled') return false
  const alreadySent = lead.messages.some(
    (row) =>
      !row.deletedAt &&
      (row.sender === 'agent' || row.sender === 'me') &&
      row.mediaKind === 'video' &&
      Boolean(row.mediaUrl),
  )
  return !alreadySent
}

/** `[Video]` plus one caption. The send path attaches the file; the caption is the WhatsApp text. */
export function pitchDeliveryDraft(name: string): string {
  const first = firstName(name)
  const who = first === 'there' ? 'Here' : `${first},`
  return `[Video] ${who} this is the short one. About 90 seconds on how dispatch stays visible.`
}

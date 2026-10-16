import { deriveInboxStatus } from '@/lib/channels/inbox-status'
import type { Lead } from '@/lib/schemas'

function notesFirstDmFailed(lead: Lead): boolean {
  return (lead.notes ?? []).some(
    (note) => note.author === 'system' && /First DM failed/i.test(note.text),
  )
}

/**
 * Re-derive inboxStatus from the conversation when it drifted.
 * Empty threads keep the assigned lane (approve → Sent while queued / first-DM
 * failed). deriveInboxStatus([]) would always force "sent", which is wrong for
 * empty reply-lane failures — but a First DM that never landed belongs under Sent.
 */
export function withHealedInboxStatus(lead: Lead): Lead {
  const active = (lead.messages ?? []).filter((row) => !row.deletedAt)
  if (active.length === 0) {
    // Migrate bad repairs: First DM failure stuck under Needs reply.
    if (
      notesFirstDmFailed(lead) &&
      (lead.inboxStatus ?? 'needs-reply') === 'needs-reply'
    ) {
      return {
        ...lead,
        inboxStatus: 'sent',
        threadLabel: 'Send failed',
      }
    }
    return lead
  }
  const inboxStatus = deriveInboxStatus(active)
  if (inboxStatus === (lead.inboxStatus ?? 'needs-reply')) return lead
  return { ...lead, inboxStatus }
}

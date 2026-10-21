import { cancelScheduledSend } from '@/lib/schedule/cancel-send'
import { listWorkspaceSends } from '@/lib/repos/send-repo'
import type { Lead } from '@/lib/schemas'

const PENDING = new Set(['queued', 'deferred', 'sending'])

/**
 * Kill quiet follow-ups the moment the lead replies.
 * Deliver-time cancel is too late for inbox UX (operator still sees “sends in 6 days”).
 */
export async function cancelPendingQuietFollowUpsForLead(
  lead: Lead,
  reason = 'Cancelled — lead replied (quiet follow-up no longer needed)',
): Promise<{ cancelled: number; sendIds: string[] }> {
  const sends = await listWorkspaceSends(lead.workspaceId)
  const pending = sends.filter(
    (row) =>
      row.leadId === lead.id &&
      (row.purpose === 'follow-up' || row.purpose === 'nudge') &&
      PENDING.has(row.status),
  )
  const sendIds: string[] = []
  for (const row of pending) {
    const result = await cancelScheduledSend(lead.workspaceId, row.id, reason)
    if (result.ok) sendIds.push(row.id)
  }
  return { cancelled: sendIds.length, sendIds }
}

import type { Lead } from '@/lib/schemas'

/**
 * True once this lead is a live sales thread.
 * A pending first-DM proposal (no approval, no messages, no schedule) is not live yet.
 */
export function leadOwnsThread(
  lead: Pick<
    Lead,
    | 'leadApproval'
    | 'messages'
    | 'inboxStatus'
    | 'autoReply'
    | 'followUpCount'
    | 'engagedNudgeCount'
  >,
): boolean {
  if ((lead.leadApproval ?? 'pending') === 'approved') return true
  if ((lead.followUpCount ?? 0) > 0 || (lead.engagedNudgeCount ?? 0) > 0) return true
  if (lead.autoReply?.scheduledAt) return true
  if (lead.inboxStatus === 'sent' || lead.inboxStatus === 'got-reply') return true
  return (lead.messages ?? []).some(
    (row) =>
      !row.deletedAt &&
      (row.sender === 'lead' || row.sender === 'agent' || row.sender === 'me'),
  )
}

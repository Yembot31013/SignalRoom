import { ensureChannelAdapters, getChannelAdapter } from '@/lib/channels'
import { recordSystemDirectSend } from '@/lib/channels/system-dm'
import { AppError } from '@/lib/errors'
import { createId } from '@/lib/ids'
import { getLead, getMember, saveLead, saveMember } from '@/lib/repos'
import { listDueSends, saveScheduledSend } from '@/lib/repos/send-repo'
import {
  enqueueQuietFollowUps,
  leadHasInboundReply,
  scheduleNextQuietFollowUp,
} from '@/lib/schedule/quiet-followups'
import { nowIso } from '@/lib/schemas'

export async function flushDueSends(limit = 40): Promise<{
  processed: number
  sent: number
  failed: number
  cancelled: number
  followUpsQueued: number
}> {
  ensureChannelAdapters()
  const due = await listDueSends(limit)
  let sent = 0
  let failed = 0
  let cancelled = 0
  let followUpsQueued = 0

  for (const row of due) {
    // If this is a follow-up and they already replied, drop it.
    if (row.leadId && row.purpose === 'follow-up') {
      const lead = await getLead(row.leadId)
      if (lead && (leadHasInboundReply(lead) || lead.inboxStatus === 'needs-reply')) {
        await saveScheduledSend({
          ...row,
          status: 'blocked',
          reason: 'Cancelled — lead already replied',
        })
        if (lead.autoReply) {
          await saveLead({ ...lead, autoReply: undefined, threadLabel: 'Needs reply' })
        }
        cancelled += 1
        continue
      }
    }

    await saveScheduledSend({ ...row, status: 'sending' })
    try {
      const adapter = getChannelAdapter(row.channel)
      let externalId = createId('dm')
      try {
        const result = await adapter.sendDirectMessage({
          workspaceId: row.workspaceId,
          to: row.to,
          text: row.body,
        })
        externalId = result.externalId || externalId
      } catch (error) {
        if (!(error instanceof AppError) || error.code !== 'channel_disconnected') {
          throw error
        }
      }

      let freshLead = row.leadId ? await getLead(row.leadId) : null
      if (row.leadId) {
        await recordSystemDirectSend({
          channel: row.channel,
          leadId: row.leadId,
          externalId,
          text: row.body,
          sentAt: nowIso(),
          status: 'sent',
        })
        freshLead = await getLead(row.leadId)
        if (freshLead) {
          const followUpCount =
            (freshLead.followUpCount ?? 0) + (row.purpose === 'follow-up' ? 1 : 0)
          freshLead = await saveLead({
            ...freshLead,
            leadApproval: 'approved',
            threadLabel: 'Sent',
            inboxStatus: 'sent',
            autoReply: undefined,
            followUpCount,
          })
        }
      }

      if (row.memberId) {
        const member = await getMember(row.memberId)
        if (member) {
          const { outboundScheduledAt: _cleared, ...rest } = member
          await saveMember({
            ...rest,
            status: 'reached-out',
            aiMindCategory: 'already-reached',
            aiMindThought:
              row.purpose === 'follow-up'
                ? 'Quiet follow-up sent — still waiting on a reply; inbox owns the thread.'
                : 'First DM sent — inbox agent owns replies for this thread.',
            reasoning:
              row.purpose === 'follow-up'
                ? 'Delivered quiet follow-up from send window.'
                : 'Delivered from scheduled send window.',
            inMind: true,
            aiMindUpdatedAt: nowIso(),
            needsMindReview: false,
          })
        }
      }

      await saveScheduledSend({ ...row, status: 'sent' })
      sent += 1

      if (freshLead && (row.purpose === 'first-dm' || row.purpose === 'follow-up')) {
        const next = await scheduleNextQuietFollowUp({ lead: freshLead })
        if (next) followUpsQueued += 1
      }
    } catch {
      await saveScheduledSend({
        ...row,
        status: 'failed',
        reason: row.reason || 'Send failed',
      })
      failed += 1
    }
  }

  const quiet = await enqueueQuietFollowUps(Math.max(10, Math.floor(limit / 2)))
  followUpsQueued += quiet.queued

  return {
    processed: due.length,
    sent,
    failed,
    cancelled,
    followUpsQueued,
  }
}

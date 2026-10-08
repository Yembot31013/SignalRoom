import { ensureChannelAdapters, getChannelAdapter } from '@/lib/channels'
import { recordSystemDirectSend } from '@/lib/channels/system-dm'
import { AppError } from '@/lib/errors'
import { createId } from '@/lib/ids'
import { getLead, getMember, saveLead, saveMember } from '@/lib/repos'
import { getScheduledSend, saveScheduledSend } from '@/lib/repos/send-repo'
import { leadHasInboundReply } from '@/lib/schedule/quiet-followups'
import { nowIso, type Lead } from '@/lib/schemas'

export type DeliverSendReason =
  | 'delivered'
  | 'already_sent'
  | 'already_blocked'
  | 'lead_replied'
  | 'needs_reply'
  | 'send_not_found'
  | 'channel_error'

export type DeliverSendResult = {
  status: 'sent' | 'cancelled' | 'failed' | 'missing'
  sendId: string
  reason: DeliverSendReason
  lead?: Lead
  error?: string
}

/** Deliver one queued ScheduledSend (channel send + lead/member bookkeeping). */
export async function deliverScheduledSend(sendId: string): Promise<DeliverSendResult> {
  const row = await getScheduledSend(sendId)
  if (!row) {
    return { status: 'missing', sendId, reason: 'send_not_found', error: 'Send not found' }
  }
  if (row.status === 'sent') {
    return { status: 'sent', sendId, reason: 'already_sent' }
  }
  if (row.status === 'blocked') {
    return { status: 'cancelled', sendId, reason: 'already_blocked' }
  }

  if (row.leadId && row.purpose === 'follow-up') {
    const lead = await getLead(row.leadId)
    if (lead && (leadHasInboundReply(lead) || lead.inboxStatus === 'needs-reply')) {
      const reason: DeliverSendReason = leadHasInboundReply(lead)
        ? 'lead_replied'
        : 'needs_reply'
      await saveScheduledSend({
        ...row,
        status: 'blocked',
        reason:
          reason === 'lead_replied'
            ? 'Cancelled — lead already replied'
            : 'Cancelled — thread needs reply (inbox owns it)',
      })
      if (lead.autoReply) {
        await saveLead({ ...lead, autoReply: undefined, threadLabel: 'Needs reply' })
      }
      return { status: 'cancelled', sendId, reason, lead }
    }
  }

  await saveScheduledSend({ ...row, status: 'sending' })
  try {
    ensureChannelAdapters()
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
      // Never mark inbox "Sent" when the channel did not accept the DM.
      throw error instanceof AppError
        ? error
        : new AppError(
            'upstream',
            error instanceof Error ? error.message : 'Direct message send failed',
          )
    }

    let freshLead: Lead | undefined
    if (row.leadId) {
      await recordSystemDirectSend({
        channel: row.channel,
        leadId: row.leadId,
        externalId,
        text: row.body,
        sentAt: nowIso(),
        status: 'sent',
      })
      const lead = await getLead(row.leadId)
      if (lead) {
        const followUpCount =
          (lead.followUpCount ?? 0) + (row.purpose === 'follow-up' ? 1 : 0)
        freshLead = await saveLead({
          ...lead,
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
              ? 'Delivered quiet follow-up from durable outreach workflow.'
              : 'Delivered from durable outreach workflow.',
          inMind: true,
          aiMindUpdatedAt: nowIso(),
          needsMindReview: false,
        })
      }
    }

    await saveScheduledSend({ ...row, status: 'sent' })
    return {
      status: 'sent',
      sendId,
      reason: 'delivered',
      ...(freshLead ? { lead: freshLead } : {}),
    }
  } catch (error) {
    await saveScheduledSend({
      ...row,
      status: 'failed',
      reason: error instanceof Error ? error.message : row.reason || 'Send failed',
    })
    return {
      status: 'failed',
      sendId,
      reason: 'channel_error',
      error: error instanceof Error ? error.message : 'Send failed',
    }
  }
}

import { ensureChannelAdapters, getChannelAdapter } from '@/lib/channels'
import { recordSystemDirectSend } from '@/lib/channels/system-dm'
import { AppError } from '@/lib/errors'
import { createId } from '@/lib/ids'
import { getLead, getListener, getMember, saveLead, saveMember } from '@/lib/repos'
import { getScheduledSend, saveScheduledSend } from '@/lib/repos/send-repo'
import { ensureQuietFollowUpAfterFirstDm } from '@/lib/schedule/ensure-quiet-followup'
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
        updatedAt: nowIso(),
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

  const stamped = nowIso()
  await saveScheduledSend({ ...row, status: 'sending', updatedAt: stamped })
  try {
    ensureChannelAdapters()
    const adapter = getChannelAdapter(row.channel)
    let externalId = createId('dm')
    let sendAlternateIds: string[] | undefined
    try {
      const listener = row.listenerId ? await getListener(row.listenerId) : null
      const member = row.memberId ? await getMember(row.memberId) : null
      const usernameHint =
        member?.channelUserId?.startsWith('@')
          ? member.channelUserId
          : member?.name?.startsWith('@')
            ? member.name
            : undefined
      const leadForPeer = row.leadId ? await getLead(row.leadId) : null
      const accessHash =
        leadForPeer?.telegramAccessHash || member?.telegramAccessHash || undefined
      const groupMessageIds = (member?.messages ?? [])
        .map((item) => {
          const match = item.id.trim().match(/_(\d+)$/)
          return match ? Number(match[1]) : NaN
        })
        .filter((id) => Number.isFinite(id) && id > 0)
      const result = await adapter.sendDirectMessage({
        workspaceId: row.workspaceId,
        to: row.to,
        text: row.body,
        ...(listener?.groupId ? { groupId: listener.groupId } : {}),
        ...(usernameHint ? { username: usernameHint } : {}),
        ...(accessHash ? { accessHash } : {}),
        ...(groupMessageIds.length ? { groupMessageIds } : {}),
        ...(row.mediaKind && row.mediaUrl
          ? { mediaKind: row.mediaKind, mediaUrl: row.mediaUrl }
          : {}),
      })
      externalId = result.externalId || externalId
      sendAlternateIds = result.alternateIds
    } catch (error) {
      // Never mark inbox "Sent" when the channel did not accept the DM.
      throw error instanceof AppError
        ? error
        : new AppError(
            'upstream',
            error instanceof Error ? error.message : 'Direct message send failed',
          )
    }

    const sentAt = nowIso()
    let freshLead: Lead | undefined
    if (row.leadId) {
      await recordSystemDirectSend({
        channel: row.channel,
        leadId: row.leadId,
        externalId,
        text: row.body,
        sentAt,
        status: 'sent',
        ...(sendAlternateIds?.length ? { alternateIds: sendAlternateIds } : {}),
        ...(row.mediaKind && row.mediaUrl
          ? {
              mediaKind: row.mediaKind,
              mediaUrl: row.mediaUrl,
              ...(row.mediaFileName ? { mediaFileName: row.mediaFileName } : {}),
              ...(row.mediaMimeType ? { mediaMimeType: row.mediaMimeType } : {}),
              ...(typeof row.mediaByteSize === 'number'
                ? { mediaByteSize: row.mediaByteSize }
                : {}),
            }
          : {}),
      })
      // recordSystemDirectSend already derived inboxStatus from messages
      // (sent / got-reply / needs-reply). Never force "sent" — that parks
      // threads that already got a reply in the wrong tab after our follow-up.
      const lead = await getLead(row.leadId)
      if (lead) {
        const followUpCount =
          (lead.followUpCount ?? 0) + (row.purpose === 'follow-up' ? 1 : 0)
        const engagedNudgeCount =
          (lead.engagedNudgeCount ?? 0) + (row.purpose === 'nudge' ? 1 : 0)
        freshLead = await saveLead({
          ...lead,
          leadApproval: 'approved',
          autoReply: undefined,
          followUpCount,
          engagedNudgeCount,
        })
        // First outbound (approve / Send now / cron) — queue quiet follow-up for TG + WA.
        const agentOutbound = (freshLead.messages ?? []).filter(
          (message) => message.sender === 'agent',
        ).length
        if (
          row.purpose === 'first-dm' ||
          (row.purpose === 'manual' && agentOutbound <= 1 && followUpCount === 0)
        ) {
          try {
            const ensured = await ensureQuietFollowUpAfterFirstDm({
              leadId: row.leadId,
              anchorSendId: sendId,
            })
            if (ensured.lead) freshLead = ensured.lead
          } catch (error) {
            console.error('Failed to queue quiet follow-up after first DM', error)
          }
        }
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
              : row.purpose === 'nudge'
                ? 'Engaged nudge sent — they had replied, then went quiet on our last message.'
                : 'First DM sent — inbox reply drafts / schedule own this thread.',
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

    await saveScheduledSend({
      ...row,
      status: 'sent',
      updatedAt: sentAt,
      sentAt,
    })
    return {
      status: 'sent',
      sendId,
      reason: 'delivered',
      ...(freshLead ? { lead: freshLead } : {}),
    }
  } catch (error) {
    const failedAt = nowIso()
    const message = error instanceof Error ? error.message : 'Send failed'
    await saveScheduledSend({
      ...row,
      status: 'failed',
      updatedAt: failedAt,
      reason: message,
    })

    // Keep the inbox lane (Sent / Needs reply / Got reply); mark Send failed for UI.
    if (row.leadId) {
      const lead = await getLead(row.leadId)
      if (lead) {
        const purposeLabel =
          row.purpose === 'follow-up'
            ? 'Follow-up'
            : row.purpose === 'nudge'
              ? 'Nudge'
              : row.purpose === 'manual'
                ? 'DM'
                : 'First DM'
        await saveLead({
          ...lead,
          autoReply: undefined,
          threadLabel: 'Send failed',
          currentDraft: lead.currentDraft?.trim() || row.body,
          notes: [
            ...lead.notes,
            {
              id: createId('note'),
              author: 'system',
              text: `${purposeLabel} failed — nothing was delivered. ${message}`,
              time: failedAt,
            },
          ].slice(-40),
        })
      }
    }
    if (row.memberId) {
      const member = await getMember(row.memberId)
      if (member) {
        const { outboundScheduledAt: _cleared, ...rest } = member
        await saveMember({
          ...rest,
          reasoning: `Outbound send failed: ${message}`,
          needsMindReview: true,
          aiMindUpdatedAt: failedAt,
        })
      }
    }

    return {
      status: 'failed',
      sendId,
      reason: 'channel_error',
      error: message,
    }
  }
}

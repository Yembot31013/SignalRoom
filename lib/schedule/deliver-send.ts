import { ensureChannelAdapters, getChannelAdapter } from '@/lib/channels'
import { recordSystemDirectSend } from '@/lib/channels/system-dm'
import { AppError } from '@/lib/errors'
import { createId } from '@/lib/ids'
import {
  deliveredVideoDescription,
  sessionReplyDraft,
  videoAlreadyOnThread,
} from '@/lib/inbox/attach-pitch-reply'
import { shouldStopOutreach } from '@/lib/inbox/stop-outreach'
import { getLead, getListener, getMember, getWorkspace, saveLead, saveMember } from '@/lib/repos'
import { getScheduledSend, saveScheduledSend } from '@/lib/repos/send-repo'
import { followUpOffersPitch, leadSignalRole, looksLikeShipperRequest } from '@/lib/leads/lead-signal-role'
import { sameTextRecently } from '@/lib/schedule/engaged-nudge'
import { ensureQuietFollowUpAfterFirstDm } from '@/lib/schedule/ensure-quiet-followup'
import { buildFollowUpDraft, leadHasInboundReply } from '@/lib/schedule/quiet-followups'
import { nowIso, type Lead } from '@/lib/schemas'

export type DeliverSendReason =
  | 'delivered'
  | 'already_sent'
  | 'already_blocked'
  | 'lead_replied'
  | 'needs_reply'
  | 'held'
  | 'paused'
  | 'closed'
  | 'duplicate_nudge'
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
  if (row.held) {
    return { status: 'cancelled', sendId, reason: 'held' }
  }
  if (row.leadId) {
    const gateLead = await getLead(row.leadId)
    if (gateLead?.outreachPaused) {
      return { status: 'cancelled', sendId, reason: 'paused' }
    }
    if (gateLead && shouldStopOutreach(gateLead)) {
      await saveScheduledSend({
        ...row,
        status: 'blocked',
        updatedAt: nowIso(),
        reason: 'Cancelled — lead declined or wrong number',
      })
      if (gateLead.autoReply || gateLead.currentDraft.trim()) {
        await saveLead({ ...gateLead, autoReply: undefined, currentDraft: '' })
      }
      return { status: 'cancelled', sendId, reason: 'closed', lead: gateLead }
    }
    if (
      gateLead &&
      row.purpose === 'nudge' &&
      sameTextRecently(gateLead, row.body, 30 * 60 * 1000)
    ) {
      await saveScheduledSend({
        ...row,
        status: 'blocked',
        updatedAt: nowIso(),
        reason: 'Duplicate check-in — the same line is already on the thread',
      })
      return { status: 'cancelled', sendId, reason: 'duplicate_nudge' }
    }
  }

  let active = row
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
    if (
      lead &&
      (leadSignalRole(lead) === 'requester' || looksLikeShipperRequest(lead)) &&
      followUpOffersPitch(row.body)
    ) {
      const body = buildFollowUpDraft(lead)
      const {
        mediaKind: _mediaKind,
        mediaUrl: _mediaUrl,
        mediaFileName: _mediaFileName,
        mediaMimeType: _mediaMimeType,
        mediaByteSize: _mediaByteSize,
        ...withoutMedia
      } = row
      active = { ...withoutMedia, body }
      await saveScheduledSend({ ...active, updatedAt: nowIso() })
      if (lead.autoReply) {
        await saveLead({
          ...lead,
          currentDraft: body,
          autoReply: { ...lead.autoReply, draft: body },
        })
      }
    }
  }

  if (active.leadId && active.mediaKind === 'video' && active.mediaUrl) {
    const lead = await getLead(active.leadId)
    if (
      lead &&
      videoAlreadyOnThread(lead) &&
      leadSignalRole(lead) !== 'requester' &&
      !looksLikeShipperRequest(lead)
    ) {
      const workspace = await getWorkspace(active.workspaceId)
      const bookingLink = workspace?.docs.commercial.calendarLink.value?.trim() || ''
      const body = bookingLink
        ? sessionReplyDraft(
            lead.name,
            bookingLink,
            deliveredVideoDescription(lead, workspace?.docs),
          )
        : active.body.replace(/^\[video(?::[^\]]+)?\]\s*/i, '').trim() || active.body
      const {
        mediaKind: _mediaKind,
        mediaUrl: _mediaUrl,
        mediaFileName: _mediaFileName,
        mediaMimeType: _mediaMimeType,
        mediaByteSize: _mediaByteSize,
        ...withoutMedia
      } = active
      active = { ...withoutMedia, body }
      await saveScheduledSend({ ...active, updatedAt: nowIso() })
      if (lead.autoReply) {
        await saveLead({
          ...lead,
          currentDraft: body,
          autoReply: { ...lead.autoReply, draft: body },
        })
      }
    }
  }

  const stamped = nowIso()
  await saveScheduledSend({ ...active, status: 'sending', updatedAt: stamped })
  try {
    ensureChannelAdapters()
    const adapter = getChannelAdapter(active.channel)
    let externalId = createId('dm')
    let sendAlternateIds: string[] | undefined
    try {
      const listener = active.listenerId ? await getListener(active.listenerId) : null
      const member = active.memberId ? await getMember(active.memberId) : null
      const usernameHint =
        member?.channelUserId?.startsWith('@')
          ? member.channelUserId
          : member?.name?.startsWith('@')
            ? member.name
            : undefined
      const leadForPeer = active.leadId ? await getLead(active.leadId) : null
      const accessHash =
        leadForPeer?.telegramAccessHash || member?.telegramAccessHash || undefined
      const groupMessageIds = (member?.messages ?? [])
        .map((item) => {
          const match = item.id.trim().match(/_(\d+)$/)
          return match ? Number(match[1]) : NaN
        })
        .filter((id) => Number.isFinite(id) && id > 0)
      const result = await adapter.sendDirectMessage({
        workspaceId: active.workspaceId,
        to: active.to,
        text: active.body,
        ...(listener?.groupId ? { groupId: listener.groupId } : {}),
        ...(usernameHint ? { username: usernameHint } : {}),
        ...(accessHash ? { accessHash } : {}),
        ...(groupMessageIds.length ? { groupMessageIds } : {}),
        ...(active.mediaKind && active.mediaUrl
          ? { mediaKind: active.mediaKind, mediaUrl: active.mediaUrl }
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
    if (active.leadId) {
      await recordSystemDirectSend({
        channel: active.channel,
        leadId: active.leadId,
        externalId,
        text: active.body,
        sentAt,
        status: 'sent',
        ...(sendAlternateIds?.length ? { alternateIds: sendAlternateIds } : {}),
        ...(active.mediaKind && active.mediaUrl
          ? {
              mediaKind: active.mediaKind,
              mediaUrl: active.mediaUrl,
              ...(active.mediaFileName ? { mediaFileName: active.mediaFileName } : {}),
              ...(active.mediaMimeType ? { mediaMimeType: active.mediaMimeType } : {}),
              ...(typeof active.mediaByteSize === 'number'
                ? { mediaByteSize: active.mediaByteSize }
                : {}),
            }
          : {}),
      })
      // recordSystemDirectSend already derived inboxStatus from messages
      // (sent / got-reply / needs-reply). Never force "sent" — that parks
      // threads that already got a reply in the wrong tab after our follow-up.
      const lead = await getLead(active.leadId)
      if (lead) {
        const followUpCount =
          (lead.followUpCount ?? 0) + (active.purpose === 'follow-up' ? 1 : 0)
        const engagedNudgeCount =
          (lead.engagedNudgeCount ?? 0) + (active.purpose === 'nudge' ? 1 : 0)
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
          active.purpose === 'first-dm' ||
          (active.purpose === 'manual' && agentOutbound <= 1 && followUpCount === 0)
        ) {
          try {
            const ensured = await ensureQuietFollowUpAfterFirstDm({
              leadId: active.leadId,
              anchorSendId: sendId,
            })
            if (ensured.lead) freshLead = ensured.lead
          } catch (error) {
            console.error('Failed to queue quiet follow-up after first DM', error)
          }
        }
      }
    }

    if (active.memberId) {
      const member = await getMember(active.memberId)
      if (member) {
        const { outboundScheduledAt: _cleared, ...rest } = member
        await saveMember({
          ...rest,
          status: 'reached-out',
          aiMindCategory: 'already-reached',
          aiMindThought:
            active.purpose === 'follow-up'
              ? 'Quiet follow-up sent — still waiting on a reply; inbox owns the thread.'
              : active.purpose === 'nudge'
                ? 'Engaged nudge sent — they had replied, then went quiet on our last message.'
                : 'First DM sent — inbox reply drafts / schedule own this thread.',
          reasoning:
            active.purpose === 'follow-up'
              ? 'Delivered quiet follow-up from durable outreach workflow.'
              : 'Delivered from durable outreach workflow.',
          inMind: true,
          aiMindUpdatedAt: nowIso(),
          needsMindReview: false,
        })
      }
    }

    await saveScheduledSend({
      ...active,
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
      ...active,
      status: 'failed',
      updatedAt: failedAt,
      reason: message,
    })

    // Keep the inbox lane (Sent / Needs reply / Got reply); mark Send failed for UI.
    if (active.leadId) {
      const lead = await getLead(active.leadId)
      if (lead) {
        const purposeLabel =
          active.purpose === 'follow-up'
            ? 'Follow-up'
            : active.purpose === 'nudge'
              ? 'Nudge'
              : active.purpose === 'manual'
                ? 'DM'
                : 'First DM'
        await saveLead({
          ...lead,
          autoReply: undefined,
          threadLabel: 'Send failed',
          currentDraft: lead.currentDraft?.trim() || active.body,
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
    if (active.memberId) {
      const member = await getMember(active.memberId)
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

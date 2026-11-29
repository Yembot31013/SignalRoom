import { waSendableHandle } from '@/lib/channels/sendable-handle'
import { AppError } from '@/lib/errors'
import { createId } from '@/lib/ids'
import {
  deliveredVideoDescription,
  sessionReplyDraft,
  videoAlreadyOnThread,
} from '@/lib/inbox/attach-pitch-reply'
import { leadSignalRole, looksLikeShipperRequest } from '@/lib/leads/lead-signal-role'
import {
  diagnoseOutboundMediaFailure,
  draftRequestsMediaDelivery,
  resolveOutboundMediaFromDraft,
} from '@/lib/inbox/outbound-media'
import { isSemanticThreadLabel } from '@/lib/inbox/thread-labels'
import { getLead, getWorkspace, saveLead } from '@/lib/repos'
import { requireWorkspaceSchedule } from '@/lib/repos/schedule-repo'
import { listWorkspaceSends, saveScheduledSend } from '@/lib/repos/send-repo'
import { deliverScheduledSend } from '@/lib/schedule/deliver-send'
import { nextSendSlot } from '@/lib/schedule/next-slot'
import { classifyReplyUrgency, type SendUrgency } from '@/lib/schedule/send-urgency'
import { nowIso, type Lead, type ScheduledSend } from '@/lib/schemas'

export type ScheduleReplyMode = 'schedule' | 'now'

export type ScheduleReplyResult = {
  lead: Lead
  scheduledSend: ScheduledSend
  mode: ScheduleReplyMode
  delivered: boolean
  scheduledAt: string
}

/**
 * Queue (or immediately deliver) a reply draft into the WhatsApp/Telegram send window.
 * Uses purpose=manual so quiet first-DM follow-ups stay separate.
 */
export async function scheduleLeadReply(input: {
  leadId: string
  workspaceId: string
  mode: ScheduleReplyMode
  draft?: string
  /** Who triggered the queue — AI auto-schedule vs operator action. */
  source?: 'auto' | 'operator'
  /** Override urgency; default classifies from thread label + latest inbound. */
  urgency?: SendUrgency
}): Promise<ScheduleReplyResult> {
  const source = input.source ?? 'operator'
  const lead = await getLead(input.leadId)
  if (!lead || lead.workspaceId !== input.workspaceId) {
    throw new AppError('not_found', 'Lead not found.')
  }
  if ((lead.leadApproval ?? 'pending') === 'pending') {
    throw new AppError('validation', 'Approve the first DM before scheduling a reply.')
  }
  if (lead.outreachPaused) {
    throw new AppError('validation', 'This chat is paused. Resume it before sending.')
  }

  let rawDraft = (input.draft ?? lead.autoReply?.draft ?? lead.currentDraft ?? '').trim()
  const workspace = await getWorkspace(input.workspaceId)
  const bookingLink = workspace?.docs.commercial.calendarLink.value?.trim() || ''
  if (videoAlreadyOnThread(lead) && draftRequestsMediaDelivery(rawDraft)) {
    rawDraft =
      bookingLink && leadSignalRole(lead) !== 'requester' && !looksLikeShipperRequest(lead)
        ? sessionReplyDraft(lead.name, bookingLink, deliveredVideoDescription(lead, workspace?.docs))
        : rawDraft.replace(/^\[video(?::[^\]]+)?\]\s*/i, '').trim()
  }
  const media = resolveOutboundMediaFromDraft(rawDraft, workspace?.docs ?? null)
  if (draftRequestsMediaDelivery(rawDraft) && !media) {
    const reason = diagnoseOutboundMediaFailure(rawDraft, workspace?.docs ?? null)
    const message =
      reason === 'missing_caption'
        ? 'This draft uses [Video] but has no caption. Add a short caption after the marker (WhatsApp and inbox must match).'
        : reason === 'unsupported_kind'
          ? 'Only [Video] media markers are supported for outreach sends right now.'
          : 'This draft asks to send a video ([Video]), but no matching outreach video is uploaded in Project docs yet.'
    throw new AppError('validation', message)
  }
  // Media sends store the caption as body so inbox matches WhatsApp.
  const draft = media ? media.caption.trim() : rawDraft
  if (!media && draft.length < 8) {
    throw new AppError('validation', 'Add a reply draft before scheduling or sending.')
  }

  const rawTo = lead.phone.trim() || lead.handle.trim()
  const to = lead.channel === 'whatsapp' ? waSendableHandle(rawTo) : rawTo.trim() || null
  if (!to) {
    throw new AppError(
      'validation',
      'This lead has no valid WhatsApp number to send to. Fix the phone/handle first.',
    )
  }

  await blockPendingManualSends(lead)

  const schedule = await requireWorkspaceSchedule(input.workspaceId)
  const urgency = input.urgency ?? classifyReplyUrgency(lead)
  const notBefore =
    input.mode === 'now'
      ? nowIso()
      : nextSendSlot({
          windows: schedule.windows,
          handle: lead.handle,
          phone: lead.phone,
          urgency,
        })

  const scheduledSend = await saveScheduledSend({
    id: createId('snd'),
    workspaceId: input.workspaceId,
    listenerId: lead.listenerId,
    leadId: lead.id,
    ...(lead.memberId ? { memberId: lead.memberId } : {}),
    channel: lead.channel,
    kind: 'direct',
    purpose: 'manual',
    to,
    body: draft,
    ...(media
      ? {
          mediaKind: media.mediaKind,
          mediaUrl: media.mediaUrl,
          ...(media.mediaFileName ? { mediaFileName: media.mediaFileName } : {}),
          ...(media.mediaMimeType ? { mediaMimeType: media.mediaMimeType } : {}),
          ...(typeof media.mediaByteSize === 'number'
            ? { mediaByteSize: media.mediaByteSize }
            : {}),
        }
      : {}),
    status: 'queued',
    notBefore,
    reason:
      input.mode === 'now'
        ? media
          ? 'Operator send now — delivering media in the WhatsApp window path'
          : 'Operator send now — delivering in the WhatsApp window path'
        : source === 'auto'
          ? 'AI reply queued for local WhatsApp send window'
          : 'Operator reply queued for local WhatsApp send window',
    createdAt: nowIso(),
  })

  // Keep semantic labels like Interested/Hot; only stamp Reply scheduled when bare.
  const nextThreadLabel = isSemanticThreadLabel(lead.threadLabel)
    ? lead.threadLabel
    : 'Reply scheduled'

  const composerDraft = media ? (draft ? `[Video] ${draft}` : '[Video]') : draft
  const stamped = await saveLead({
    ...lead,
    currentDraft: composerDraft,
    autoReply: { scheduledAt: notBefore, draft: composerDraft },
    threadLabel: nextThreadLabel,
    flaggedAsHot: lead.flaggedAsHot,
    notes: [
      ...lead.notes,
      {
        id: createId('note'),
        author: 'system',
        text:
          input.mode === 'now'
            ? `Reply send-now queued (${scheduledSend.id}).`
            : source === 'auto'
              ? `AI scheduled reply for ${notBefore} (${scheduledSend.id}).`
              : `Reply scheduled for ${notBefore} (${scheduledSend.id}).`,
        time: nowIso(),
      },
    ].slice(-40),
  })

  if (input.mode === 'now') {
    const delivered = await deliverScheduledSend(scheduledSend.id)
    const fresh = (await getLead(lead.id)) ?? stamped
    if (delivered.status !== 'sent') {
      throw new AppError(
        'upstream',
        delivered.error || 'Could not deliver the reply right now. It stays queued for the next cron tick.',
      )
    }
    return {
      lead: fresh,
      scheduledSend: (await listWorkspaceSends(input.workspaceId)).find(
        (row) => row.id === scheduledSend.id,
      ) ?? scheduledSend,
      mode: 'now',
      delivered: true,
      scheduledAt: notBefore,
    }
  }

  return {
    lead: stamped,
    scheduledSend,
    mode: 'schedule',
    delivered: false,
    scheduledAt: notBefore,
  }
}

/** Preview the next local send-window slot for this lead (no side effects). */
export async function previewReplySendSlot(input: {
  leadId: string
  workspaceId: string
  urgency?: SendUrgency
}): Promise<string | null> {
  const lead = await getLead(input.leadId)
  if (!lead || lead.workspaceId !== input.workspaceId) return null
  const schedule = await requireWorkspaceSchedule(input.workspaceId)
  return nextSendSlot({
    windows: schedule.windows,
    handle: lead.handle,
    phone: lead.phone,
    urgency: input.urgency ?? classifyReplyUrgency(lead),
  })
}

async function blockPendingManualSends(lead: Lead): Promise<void> {
  const sends = await listWorkspaceSends(lead.workspaceId)
  const pending = sends.filter(
    (row) =>
      row.leadId === lead.id &&
      row.purpose === 'manual' &&
      (row.status === 'queued' || row.status === 'deferred' || row.status === 'sending'),
  )
  for (const row of pending) {
    await saveScheduledSend({
      ...row,
      status: 'blocked',
      reason: 'Replaced by a newer operator reply',
      updatedAt: nowIso(),
    })
  }
}

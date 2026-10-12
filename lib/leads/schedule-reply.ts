import { waSendableHandle } from '@/lib/channels/sendable-handle'
import { AppError } from '@/lib/errors'
import { createId } from '@/lib/ids'
import { getLead, saveLead } from '@/lib/repos'
import { requireWorkspaceSchedule } from '@/lib/repos/schedule-repo'
import { listWorkspaceSends, saveScheduledSend } from '@/lib/repos/send-repo'
import { deliverScheduledSend } from '@/lib/schedule/deliver-send'
import { nextSendSlot } from '@/lib/schedule/next-slot'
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
 * Queue (or immediately deliver) an operator reply draft into the WhatsApp/Telegram
 * send window. Uses purpose=manual so quiet first-DM follow-ups stay separate.
 */
export async function scheduleLeadReply(input: {
  leadId: string
  workspaceId: string
  mode: ScheduleReplyMode
  draft?: string
}): Promise<ScheduleReplyResult> {
  const lead = await getLead(input.leadId)
  if (!lead || lead.workspaceId !== input.workspaceId) {
    throw new AppError('not_found', 'Lead not found.')
  }
  if ((lead.leadApproval ?? 'pending') === 'pending') {
    throw new AppError('validation', 'Approve the first DM before scheduling a reply.')
  }

  const draft = (input.draft ?? lead.autoReply?.draft ?? lead.currentDraft ?? '').trim()
  if (draft.length < 8) {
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
  const notBefore =
    input.mode === 'now'
      ? nowIso()
      : nextSendSlot({
          windows: schedule.windows,
          handle: lead.handle,
          phone: lead.phone,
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
    status: 'queued',
    notBefore,
    reason:
      input.mode === 'now'
        ? 'Operator send now — delivering in the WhatsApp window path'
        : 'Operator reply queued for local WhatsApp send window',
    createdAt: nowIso(),
  })

  const stamped = await saveLead({
    ...lead,
    currentDraft: draft,
    autoReply: { scheduledAt: notBefore, draft },
    threadLabel: 'Reply scheduled',
    flaggedAsHot: lead.flaggedAsHot,
    notes: [
      ...lead.notes,
      {
        id: createId('note'),
        author: 'system',
        text:
          input.mode === 'now'
            ? `Reply send-now queued (${scheduledSend.id}).`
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
}): Promise<string | null> {
  const lead = await getLead(input.leadId)
  if (!lead || lead.workspaceId !== input.workspaceId) return null
  const schedule = await requireWorkspaceSchedule(input.workspaceId)
  return nextSendSlot({
    windows: schedule.windows,
    handle: lead.handle,
    phone: lead.phone,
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

import { createId } from '@/lib/ids'
import { getLead, saveLead } from '@/lib/repos'
import { requireWorkspaceSchedule } from '@/lib/repos/schedule-repo'
import { getScheduledSend, listWorkspaceSends, saveScheduledSend } from '@/lib/repos/send-repo'
import { getWorkspace } from '@/lib/repos/workspace-repo'
import { followUpVideoSoftAsset } from '@/lib/docs/project-videos'
import {
  buildFollowUpDraft,
  hasPendingOutbound,
  lastOutboundAt,
  leadHasInboundReply,
} from '@/lib/schedule/quiet-followups'
import { nextSendSlot } from '@/lib/schedule/next-slot'
import { urgencyForPurpose } from '@/lib/schedule/send-urgency'
import { startOutreachWorkflow } from '@/lib/schedule/start-outreach-workflow'
import { nowIso, type Lead, type ScheduledSend } from '@/lib/schemas'

export type QueueQuietFollowUpResult = {
  queued: boolean
  send?: ScheduledSend
  lead?: Lead
  reason?: string
}

/**
 * Queue the next quiet follow-up when the thread is waiting on a reply.
 * Idempotent — skips if one is already pending/sent or they already replied.
 * Telegram + WhatsApp.
 */
export async function queueQuietFollowUpForLead(leadId: string): Promise<QueueQuietFollowUpResult> {
  const lead = await getLead(leadId)
  if (!lead) return { queued: false, reason: 'missing_lead' }
  if (lead.outreachPaused) return { queued: false, reason: 'paused', lead }
  if ((lead.leadApproval ?? 'pending') !== 'approved') {
    return { queued: false, reason: 'not_approved' }
  }
  if (leadHasInboundReply(lead)) return { queued: false, reason: 'has_inbound_reply' }
  if (lead.inboxStatus === 'needs-reply') return { queued: false, reason: 'needs_reply' }

  const schedule = await requireWorkspaceSchedule(lead.workspaceId)
  const quietDays = schedule.quietFollowUpDays ?? 5
  const maxFollowUps = schedule.maxFollowUps ?? 2
  if ((lead.followUpCount ?? 0) >= maxFollowUps) {
    return { queued: false, reason: 'max_follow_ups' }
  }

  if (await hasPendingOutbound(lead.id, lead.workspaceId)) {
    return { queued: false, reason: 'pending_outbound', lead }
  }

  const sends = await listWorkspaceSends(lead.workspaceId)
  const pendingFollowUp = sends.some(
    (row) =>
      row.leadId === lead.id &&
      row.purpose === 'follow-up' &&
      (row.status === 'queued' || row.status === 'deferred' || row.status === 'sending'),
  )
  if (pendingFollowUp) return { queued: false, reason: 'follow_up_pending', lead }

  const lastOut = lastOutboundAt(lead)
  if (lastOut == null) return { queued: false, reason: 'no_outbound' }

  const from = new Date(lastOut + quietDays * 24 * 60 * 60 * 1000)
  const workspace = await getWorkspace(lead.workspaceId)
  const offerLine =
    workspace?.docs.positioning.oneLiner.value?.trim() ||
    workspace?.docs.positioning.solution.value?.trim() ||
    undefined
  const softAsset = followUpVideoSoftAsset(workspace?.docs)
  const draft = buildFollowUpDraft(lead, offerLine, {
    ...(softAsset ? { softAsset } : {}),
    docs: workspace?.docs ?? null,
  })
  const to = lead.phone.trim() || lead.handle.trim()
  if (!to) return { queued: false, reason: 'no_handle' }

  const notBefore = nextSendSlot({
    windows: schedule.windows,
    handle: lead.handle,
    phone: lead.phone,
    from: from.getTime() > Date.now() ? from : new Date(),
    urgency: urgencyForPurpose('follow-up'),
  })

  const send = await saveScheduledSend({
    id: createId('snd'),
    workspaceId: lead.workspaceId,
    listenerId: lead.listenerId,
    leadId: lead.id,
    ...(lead.memberId ? { memberId: lead.memberId } : {}),
    channel: lead.channel,
    kind: 'direct',
    purpose: 'follow-up',
    to,
    body: draft,
    status: 'queued',
    notBefore,
    reason: `Quiet follow-up after ${quietDays} quiet day(s)`,
    createdAt: nowIso(),
  })

  const next = await saveLead({
    ...lead,
    threadLabel: 'Reply scheduled',
    autoReply: { scheduledAt: notBefore, draft },
    notes: [
      ...lead.notes,
      {
        id: createId('note'),
        author: 'system',
        text: `Quiet follow-up queued for ${notBefore} (${lead.channel}).`,
        time: nowIso(),
      },
    ].slice(-40),
  })

  return { queued: true, send, lead: next }
}

/**
 * After a first DM lands — queue quiet follow-up (if missing) and attach durable workflow.
 */
export async function ensureQuietFollowUpAfterFirstDm(input: {
  leadId: string
  anchorSendId: string
}): Promise<QueueQuietFollowUpResult> {
  const result = await queueQuietFollowUpForLead(input.leadId)
  await attachWorkflowIfNeeded(input.leadId, input.anchorSendId)
  return result
}

async function attachWorkflowIfNeeded(leadId: string, anchorSendId: string): Promise<void> {
  const anchor = await getScheduledSend(anchorSendId)
  if (!anchor || anchor.workflowRunId) return
  try {
    await startOutreachWorkflow({ leadId, firstSendId: anchorSendId })
  } catch (error) {
    console.error('Failed to start quiet follow-up workflow', error)
  }
}

/**
 * Legacy heal: sent threads with a first DM but no follow-up queued yet
 * (e.g. Send now before workflow attach). Telegram + WhatsApp.
 */
export async function ensureMissingFollowUpsForWorkspace(
  workspaceId: string,
  limit = 20,
): Promise<{ queued: number }> {
  const { listLeads } = await import('@/lib/repos')
  const leads = await listLeads(workspaceId)
  let queued = 0
  for (const lead of leads) {
    if (queued >= limit) break
    if (lead.inboxStatus !== 'sent') continue
    if ((lead.leadApproval ?? 'pending') !== 'approved') continue
    if (leadHasInboundReply(lead)) continue
    const result = await queueQuietFollowUpForLead(lead.id)
    if (!result.queued || !result.send) continue
    const sends = await listWorkspaceSends(workspaceId)
    const anchor =
      sends.find(
        (row) =>
          row.leadId === lead.id &&
          row.status === 'sent' &&
          (row.purpose === 'first-dm' || row.purpose === 'manual'),
      ) || result.send
    await attachWorkflowIfNeeded(lead.id, anchor.id)
    queued += 1
  }
  return { queued }
}

import { createId } from '@/lib/ids'
import { getKv } from '@/lib/kv'
import { listLeads, saveLead } from '@/lib/repos'
import { keys } from '@/lib/repos/keys'
import { requireWorkspaceSchedule } from '@/lib/repos/schedule-repo'
import { listDueSends, saveScheduledSend } from '@/lib/repos/send-repo'
import { getWorkspace } from '@/lib/repos/workspace-repo'
import { deliverScheduledSend } from '@/lib/schedule/deliver-send'
import { nextSendSlot } from '@/lib/schedule/next-slot'
import {
  buildFollowUpDraft,
  hasPendingOutbound,
  isQuietForFollowUp,
} from '@/lib/schedule/quiet-followups'
import { startOutreachWorkflow } from '@/lib/schedule/start-outreach-workflow'
import { nowIso } from '@/lib/schemas'

/**
 * Safety net for orphaned queued sends (no workflow attached) and quiet threads
 * that never got a follow-up workflow. Primary path is outreachLeadWorkflow.
 */
export async function flushDueSends(limit = 40): Promise<{
  processed: number
  sent: number
  failed: number
  cancelled: number
  workflowsStarted: number
}> {
  const due = await listDueSends(limit * 2)
  const orphans = due.filter((row) => !row.workflowRunId).slice(0, limit)

  let sent = 0
  let failed = 0
  let cancelled = 0

  for (const row of orphans) {
    const result = await deliverScheduledSend(row.id)
    if (result.status === 'sent') sent += 1
    else if (result.status === 'cancelled') cancelled += 1
    else if (result.status === 'failed') failed += 1
  }

  const workflowsStarted = await startOrphanQuietWorkflows(Math.max(5, Math.floor(limit / 2)))

  return {
    processed: orphans.length,
    sent,
    failed,
    cancelled,
    workflowsStarted,
  }
}

async function startOrphanQuietWorkflows(limit: number): Promise<number> {
  const kv = getKv()
  const workspaceIds = await kv.smembers(keys.allWorkspaces())
  let started = 0

  for (const workspaceId of workspaceIds) {
    if (started >= limit) break
    const schedule = await requireWorkspaceSchedule(workspaceId)
    const quietDays = schedule.quietFollowUpDays ?? 5
    const maxFollowUps = schedule.maxFollowUps ?? 2
    const workspace = await getWorkspace(workspaceId)
    const offerLine =
      workspace?.docs.positioning.oneLiner.value?.trim() ||
      workspace?.docs.positioning.solution.value?.trim() ||
      undefined
    const leads = await listLeads(workspaceId)

    for (const lead of leads) {
      if (started >= limit) break
      if (!isQuietForFollowUp(lead, { quietDays, maxFollowUps })) continue
      if (await hasPendingOutbound(lead.id, workspaceId)) continue

      const draft = buildFollowUpDraft(lead, offerLine)
      const notBefore = nextSendSlot({
        windows: schedule.windows,
        handle: lead.handle,
        phone: lead.phone,
      })
      const to = lead.phone.trim() || lead.handle.trim()
      const send = await saveScheduledSend({
        id: createId('snd'),
        workspaceId,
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
        reason: `Orphan quiet follow-up after ${quietDays} day(s)`,
        createdAt: nowIso(),
      })
      await saveLead({
        ...lead,
        threadLabel: 'Reply scheduled',
        autoReply: { scheduledAt: notBefore, draft },
      })

      try {
        await startOutreachWorkflow({ leadId: lead.id, firstSendId: send.id })
        started += 1
      } catch {
        // leave queued for next cron deliver as orphan
      }
    }
  }

  return started
}

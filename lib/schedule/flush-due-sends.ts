import { followUpVideoSoftAsset } from '@/lib/docs/project-videos'
import { createId } from '@/lib/ids'
import { getKv } from '@/lib/kv'
import { logger } from '@/lib/logger'
import { listLeads, saveLead } from '@/lib/repos'
import { keys } from '@/lib/repos/keys'
import { requireWorkspaceSchedule } from '@/lib/repos/schedule-repo'
import { listDueSends, saveScheduledSend } from '@/lib/repos/send-repo'
import { getWorkspace } from '@/lib/repos/workspace-repo'
import {
  explainDeliverDecision,
  explainDueScanDecision,
  explainFlushSummary,
  explainQuietSkip,
  explainQuietWorkflowFailure,
  explainQuietWorkflowStart,
} from '@/lib/schedule/cron-trace'
import { deliverScheduledSend } from '@/lib/schedule/deliver-send'
import { isCronDeliverable } from '@/lib/schedule/due-send-policy'
import { nextSendSlot } from '@/lib/schedule/next-slot'
import { urgencyForPurpose } from '@/lib/schedule/send-urgency'
import { ensureMissingFollowUpsForWorkspace } from '@/lib/schedule/ensure-quiet-followup'
import { queueEngagedNudgesForWorkspace } from '@/lib/schedule/engaged-nudge'
import {
  buildFollowUpDraft,
  diagnoseQuietForFollowUp,
  hasPendingOutbound,
} from '@/lib/schedule/quiet-followups'
import { startOutreachWorkflow } from '@/lib/schedule/start-outreach-workflow'
import { nowIso } from '@/lib/schemas'

const SCOPE = 'cron.sends'

/**
 * Safety net for orphaned queued sends (no workflow attached) and quiet threads
 * that never got a follow-up workflow. Primary path is outreachLeadWorkflow.
 */
export async function flushDueSends(limit = 40): Promise<{
  processed: number
  sent: number
  failed: number
  cancelled: number
  missing: number
  skippedWithWorkflow: number
  dueTotal: number
  workflowsStarted: number
  workflowStartFailures: number
  durationMs: number
}> {
  const startedAt = Date.now()
  logger.info(
    SCOPE,
    `Flush STARTED — safety-net tick (limit=${limit}). Will deliver orphan queued sends, skip workflow-owned ones, then scan for quiet follow-ups and engaged-stall nudges.`,
    { limit },
  )

  const nowMs = Date.now()
  const due = await listDueSends(limit * 2)
  const deliverable = due.filter((row) => isCronDeliverable(row, nowMs)).slice(0, limit)
  const skippedWithWorkflow = due.filter((row) => !isCronDeliverable(row, nowMs))

  logger.info(
    SCOPE,
    explainDueScanDecision({
      dueTotal: due.length,
      orphans: deliverable.length,
      skippedWithWorkflow: skippedWithWorkflow.length,
      limit,
    }),
    {
      dueTotal: due.length,
      orphans: deliverable.length,
      skippedWithWorkflow: skippedWithWorkflow.length,
      sampleOrphanIds: deliverable.slice(0, 5).map((row) => row.id),
      sampleWorkflowIds: skippedWithWorkflow.slice(0, 5).map((row) => row.workflowRunId),
    },
  )

  for (const row of skippedWithWorkflow.slice(0, 5)) {
    logger.info(
      SCOPE,
      `Due send SKIPPED — Workflow still owns this row within grace (workflowRunId=${row.workflowRunId}). Cron will not deliver yet. sendId=${row.id}; leadId=${row.leadId}; purpose=${row.purpose}.`,
      {
        sendId: row.id,
        leadId: row.leadId,
        workflowRunId: row.workflowRunId,
        purpose: row.purpose,
      },
    )
  }
  if (skippedWithWorkflow.length > 5) {
    logger.info(
      SCOPE,
      `Due send SKIPPED — ${skippedWithWorkflow.length - 5} more workflow-owned send(s) omitted from per-row logs (same reason).`,
    )
  }

  let sent = 0
  let failed = 0
  let cancelled = 0
  let missing = 0

  for (const row of deliverable) {
    logger.info(
      SCOPE,
      `Deliver ATTEMPT — safety-net delivering (orphan or stale workflow-owned). sendId=${row.id}; leadId=${row.leadId}; purpose=${row.purpose}; channel=${row.channel}; to=${row.to}; notBefore=${row.notBefore}; status=${row.status}; workflowRunId=${row.workflowRunId ?? 'none'}.`,
      {
        sendId: row.id,
        leadId: row.leadId,
        purpose: row.purpose,
        channel: row.channel,
        to: row.to,
        notBefore: row.notBefore,
        status: row.status,
        workflowRunId: row.workflowRunId,
        reason: row.reason,
      },
    )

    const result = await deliverScheduledSend(row.id)
    const statement = explainDeliverDecision(row, result)

    if (result.status === 'sent') {
      sent += 1
      logger.info(SCOPE, statement, {
        sendId: row.id,
        leadId: row.leadId,
        purpose: row.purpose,
        reason: result.reason,
      })
    } else if (result.status === 'cancelled') {
      cancelled += 1
      logger.info(SCOPE, statement, {
        sendId: row.id,
        leadId: row.leadId,
        purpose: row.purpose,
        reason: result.reason,
      })
    } else if (result.status === 'failed') {
      failed += 1
      logger.error(SCOPE, statement, {
        sendId: row.id,
        leadId: row.leadId,
        purpose: row.purpose,
        reason: result.reason,
        error: result.error,
      })
    } else if (result.status === 'missing') {
      missing += 1
      logger.warn(SCOPE, statement, { sendId: row.id, reason: result.reason })
    }
  }

  // Legacy: first DMs that landed without a follow-up (Send now / failed workflow).
  const healed = await healMissingFollowUps(Math.max(5, Math.floor(limit / 2)))
  const quiet = await startOrphanQuietWorkflows(Math.max(5, Math.floor(limit / 2)))
  const nudged = await healEngagedStalls(Math.max(5, Math.floor(limit / 2)))
  const durationMs = Date.now() - startedAt

  const summary = {
    processed: deliverable.length,
    sent,
    failed,
    cancelled,
    missing,
    skippedWithWorkflow: skippedWithWorkflow.length,
    dueTotal: due.length,
    workflowsStarted: quiet.started + healed.queued + nudged.queued,
    workflowStartFailures: quiet.failures,
    workspacesScanned: quiet.workspacesScanned,
    quietLeadsConsidered: quiet.leadsConsidered,
    durationMs,
  }

  logger.info(SCOPE, explainFlushSummary(summary), summary)
  return {
    processed: summary.processed,
    sent: summary.sent,
    failed: summary.failed,
    cancelled: summary.cancelled,
    missing: summary.missing,
    skippedWithWorkflow: summary.skippedWithWorkflow,
    dueTotal: summary.dueTotal,
    workflowsStarted: summary.workflowsStarted,
    workflowStartFailures: summary.workflowStartFailures,
    durationMs: summary.durationMs,
  }
}

async function healMissingFollowUps(limit: number): Promise<{ queued: number }> {
  const kv = getKv()
  const workspaceIds = await kv.smembers(keys.allWorkspaces())
  let queued = 0
  for (const workspaceId of workspaceIds) {
    if (queued >= limit) break
    const result = await ensureMissingFollowUpsForWorkspace(
      workspaceId,
      Math.max(1, limit - queued),
    )
    queued += result.queued
  }
  if (queued > 0) {
    logger.info(
      SCOPE,
      `Follow-up heal — queued ${queued} missing quiet follow-up(s) for sent threads (TG + WA).`,
      { queued },
    )
  }
  return { queued }
}

async function healEngagedStalls(limit: number): Promise<{ queued: number }> {
  const kv = getKv()
  const workspaceIds = await kv.smembers(keys.allWorkspaces())
  let queued = 0
  for (const workspaceId of workspaceIds) {
    if (queued >= limit) break
    const result = await queueEngagedNudgesForWorkspace(workspaceId, Math.max(1, limit - queued))
    queued += result.queued
  }
  if (queued > 0) {
    logger.info(
      SCOPE,
      `Engaged stall — queued ${queued} nudge(s) for threads that replied, then went quiet on our last message.`,
      { queued },
    )
  }
  return { queued }
}

async function startOrphanQuietWorkflows(limit: number): Promise<{
  started: number
  failures: number
  workspacesScanned: number
  leadsConsidered: number
}> {
  const kv = getKv()
  const workspaceIds = await kv.smembers(keys.allWorkspaces())
  let started = 0
  let failures = 0
  let leadsConsidered = 0
  const skipCounts: Record<string, number> = {}

  logger.info(
    SCOPE,
    `Quiet scan STARTED — looking for approved/sent leads past quietFollowUpDays with no pending outbound and no workflow (limit=${limit}; workspaces=${workspaceIds.length}).`,
    { workspaceCount: workspaceIds.length, limit },
  )

  for (const workspaceId of workspaceIds) {
    if (started >= limit) {
      logger.info(
        SCOPE,
        `Quiet scan STOPPED early — already started ${started} workflow(s) (limit=${limit}). Remaining workspaces will wait for the next tick.`,
        { started, limit },
      )
      break
    }
    const schedule = await requireWorkspaceSchedule(workspaceId)
    const quietDays = schedule.quietFollowUpDays ?? 5
    const maxFollowUps = schedule.maxFollowUps ?? 2
    const workspace = await getWorkspace(workspaceId)
    const offerLine =
      workspace?.docs.positioning.oneLiner.value?.trim() ||
      workspace?.docs.positioning.solution.value?.trim() ||
      undefined
    const leads = await listLeads(workspaceId)

    logger.info(
      SCOPE,
      `Quiet scan workspace — workspaceId=${workspaceId}; leads=${leads.length}; quietFollowUpDays=${quietDays}; maxFollowUps=${maxFollowUps}.`,
      { workspaceId, leadCount: leads.length, quietDays, maxFollowUps },
    )

    for (const lead of leads) {
      if (started >= limit) break
      leadsConsidered += 1

      const quiet = diagnoseQuietForFollowUp(lead, { quietDays, maxFollowUps })
      if (!quiet.ok) {
        skipCounts[quiet.reason] = (skipCounts[quiet.reason] ?? 0) + 1
        continue
      }

      if (await hasPendingOutbound(lead.id, workspaceId)) {
        skipCounts.pending_outbound = (skipCounts.pending_outbound ?? 0) + 1
        logger.info(
          SCOPE,
          explainQuietSkip('pending_outbound', { leadId: lead.id, workspaceId }),
          { workspaceId, leadId: lead.id },
        )
        continue
      }

      const softAsset = followUpVideoSoftAsset(workspace?.docs)
      const draft = buildFollowUpDraft(lead, offerLine, {
        ...(softAsset ? { softAsset } : {}),
        docs: workspace?.docs ?? null,
      })
      const notBefore = nextSendSlot({
        windows: schedule.windows,
        handle: lead.handle,
        phone: lead.phone,
        urgency: urgencyForPurpose('follow-up'),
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
        const run = await startOutreachWorkflow({ leadId: lead.id, firstSendId: send.id })
        started += 1
        logger.info(
          SCOPE,
          explainQuietWorkflowStart({
            leadId: lead.id,
            workspaceId,
            sendId: send.id,
            notBefore,
            workflowRunId: run.runId,
            quietDays,
          }),
          {
            workspaceId,
            leadId: lead.id,
            sendId: send.id,
            notBefore,
            workflowRunId: run.runId,
          },
        )
      } catch (error) {
        failures += 1
        const message = error instanceof Error ? error.message : String(error)
        logger.error(
          SCOPE,
          explainQuietWorkflowFailure({
            leadId: lead.id,
            workspaceId,
            sendId: send.id,
            error: message,
          }),
          {
            workspaceId,
            leadId: lead.id,
            sendId: send.id,
            error: message,
          },
        )
      }
    }
  }

  const skipSummary = Object.entries(skipCounts)
    .map(([reason, count]) => `${reason}=${count}`)
    .join(', ')

  logger.info(
    SCOPE,
    [
      `Quiet scan FINISHED — workspaces=${workspaceIds.length}; leadsConsidered=${leadsConsidered};`,
      `workflowsStarted=${started}; startFailures=${failures}.`,
      skipSummary
        ? `Skip tallies (not quiet / already pending): ${skipSummary}.`
        : 'No quiet skips recorded (no leads scanned or all eligible).',
    ].join(' '),
    {
      workspacesScanned: workspaceIds.length,
      leadsConsidered,
      started,
      failures,
      skipCounts,
    },
  )

  return {
    started,
    failures,
    workspacesScanned: workspaceIds.length,
    leadsConsidered,
  }
}

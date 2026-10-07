import type { DeliverSendResult } from '@/lib/schedule/deliver-send'
import type { ScheduledSend } from '@/lib/schemas'

export function explainCronAuthDecision(opts: {
  secretConfigured: boolean
  authorized: boolean
  hasAuthHeader: boolean
}): string {
  if (!opts.secretConfigured) {
    return 'Auth SKIPPED — CRON_SECRET is unset, so this invocation is accepted without a bearer check. Set CRON_SECRET in production.'
  }
  if (opts.authorized) {
    return 'Auth PASSED — Authorization bearer matches CRON_SECRET. Proceeding to flush orphan sends and quiet follow-ups.'
  }
  return opts.hasAuthHeader
    ? 'Auth FAILED — Authorization header present but bearer did not match CRON_SECRET. Rejecting with 401; queue will not be flushed.'
    : 'Auth FAILED — missing Authorization bearer while CRON_SECRET is set. Rejecting with 401; queue will not be flushed.'
}

export function explainDueScanDecision(opts: {
  dueTotal: number
  orphans: number
  skippedWithWorkflow: number
  limit: number
}): string {
  if (opts.dueTotal === 0) {
    return 'Due scan DONE — no queued sends are due yet. Nothing to deliver this tick.'
  }
  const parts = [
    `Due scan DONE — found ${opts.dueTotal} due send(s).`,
    `${opts.orphans} orphan(s) have no workflowRunId (cron will deliver, up to limit=${opts.limit}).`,
  ]
  if (opts.skippedWithWorkflow > 0) {
    parts.push(
      `${opts.skippedWithWorkflow} SKIPPED because a Workflow already owns them (workflowRunId set) — cron will not double-send.`,
    )
  }
  return parts.join(' ')
}

export function explainDeliverDecision(
  row: Pick<ScheduledSend, 'id' | 'leadId' | 'purpose' | 'channel' | 'to' | 'notBefore'>,
  result: DeliverSendResult,
): string {
  const who = `sendId=${row.id}; leadId=${row.leadId ?? 'none'}; purpose=${row.purpose}; channel=${row.channel}; to=${row.to}`
  const code = result.reason ?? result.status

  switch (code) {
    case 'delivered':
      return `Deliver PASSED — orphan send delivered on the channel. ${who}. Done.`
    case 'already_sent':
      return `Deliver SKIPPED — send was already marked sent (idempotent). ${who}. Done.`
    case 'already_blocked':
      return `Deliver CANCELLED — send was already blocked earlier (e.g. previous cancel). ${who}. Done.`
    case 'lead_replied':
      return `Deliver CANCELLED — lead already replied inbound, so follow-up was blocked instead of sent. ${who}. Done.`
    case 'needs_reply':
      return `Deliver CANCELLED — lead inboxStatus is needs-reply (human/agent owns the thread), so follow-up was blocked. ${who}. Done.`
    case 'send_not_found':
      return `Deliver MISSING — scheduled send row gone from store (deleted or never persisted). sendId=${row.id}. Done.`
    case 'channel_error':
      return `Deliver FAILED — channel send threw: ${result.error ?? 'unknown error'}. ${who}. Marked failed; next tick will not retry this row as queued.`
    default:
      if (result.status === 'failed') {
        return `Deliver FAILED — ${result.error ?? code}. ${who}.`
      }
      if (result.status === 'cancelled') {
        return `Deliver CANCELLED — ${code}. ${who}.`
      }
      if (result.status === 'missing') {
        return `Deliver MISSING — ${code}. sendId=${row.id}.`
      }
      return `Deliver DONE — status=${result.status} reason=${code}. ${who}.`
  }
}

export function explainQuietSkip(reason: string, opts: { leadId: string; workspaceId: string }): string {
  const who = `workspaceId=${opts.workspaceId}; leadId=${opts.leadId}`
  switch (reason) {
    case 'not_approved':
      return `Quiet SKIPPED — lead is not approved yet, so no follow-up. ${who}.`
    case 'not_sent_status':
      return `Quiet SKIPPED — inboxStatus is not "sent" (thread not in waiting-on-reply state). ${who}.`
    case 'has_inbound_reply':
      return `Quiet SKIPPED — lead already replied; follow-up would be rude. ${who}.`
    case 'max_follow_ups':
      return `Quiet SKIPPED — already hit maxFollowUps for this lead. ${who}.`
    case 'no_outbound':
      return `Quiet SKIPPED — no prior outbound message to measure quiet time from. ${who}.`
    case 'still_in_quiet_window':
      return `Quiet SKIPPED — last outbound is still inside the quietFollowUpDays window. ${who}.`
    case 'pending_outbound':
      return `Quiet SKIPPED — a queued/deferred/sending outbound already exists for this lead; will not stack another. ${who}.`
    default:
      return `Quiet SKIPPED — reason=${reason}. ${who}.`
  }
}

export function explainQuietWorkflowStart(opts: {
  leadId: string
  workspaceId: string
  sendId: string
  notBefore: string
  workflowRunId?: string
  quietDays: number
}): string {
  const runLabel = opts.workflowRunId ?? 'unknown'
  return [
    'Quiet workflow STARTED — orphan quiet lead had no workflow;',
    `queued follow-up sendId=${opts.sendId} notBefore=${opts.notBefore}`,
    `(quietFollowUpDays=${opts.quietDays}).`,
    `workflowRunId=${runLabel}; workspaceId=${opts.workspaceId}; leadId=${opts.leadId}.`,
    'Workflow owns sleep + deliver from here.',
  ].join(' ')
}

export function explainQuietWorkflowFailure(opts: {
  leadId: string
  workspaceId: string
  sendId: string
  error: string
}): string {
  return [
    'Quiet workflow FAILED to start — send stays queued as an orphan for the next cron tick.',
    `error="${opts.error}"; sendId=${opts.sendId}; workspaceId=${opts.workspaceId}; leadId=${opts.leadId}.`,
  ].join(' ')
}

export function explainFlushSummary(opts: {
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
}): string {
  return [
    `Flush FINISHED in ${opts.durationMs}ms —`,
    `due=${opts.dueTotal}, orphanProcessed=${opts.processed},`,
    `sent=${opts.sent}, cancelled=${opts.cancelled}, failed=${opts.failed}, missing=${opts.missing},`,
    `skippedOwnedByWorkflow=${opts.skippedWithWorkflow},`,
    `quietWorkflowsStarted=${opts.workflowsStarted}, quietStartFailures=${opts.workflowStartFailures}.`,
  ].join(' ')
}

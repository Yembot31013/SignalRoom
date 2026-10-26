import type { ScheduledSend } from '@/lib/schemas'

/** After this, a `sending` row is treated as crashed mid-flight and may be retried. */
export const STALE_SENDING_MS = 10 * 60_000

/**
 * Workflow-owned `queued` rows past notBefore by this long are treated as orphans
 * (workflow start wrote a run id but never delivered). Keep short so overdue
 * first DMs are not stuck waiting on a sleeping/failed workflow.
 */
export const WORKFLOW_ORPHAN_GRACE_MS = 2 * 60_000

export function sendUpdatedAtMs(row: Pick<ScheduledSend, 'updatedAt' | 'createdAt'>): number {
  const raw = row.updatedAt || row.createdAt
  const ms = Date.parse(raw)
  return Number.isNaN(ms) ? 0 : ms
}

/** Whether this row belongs in the due index (cron / safety-net can discover it). */
export function shouldTrackInDueIndex(status: ScheduledSend['status']): boolean {
  return status === 'queued' || status === 'deferred' || status === 'sending'
}

/**
 * Ready for delivery attempt now:
 * - queued/deferred with notBefore elapsed
 * - sending stuck longer than STALE_SENDING_MS (crash recovery)
 */
export function isDueForDelivery(row: ScheduledSend, nowMs: number = Date.now()): boolean {
  if (row.held) return false
  if (row.status === 'queued' || row.status === 'deferred') {
    return Date.parse(row.notBefore) <= nowMs
  }
  if (row.status === 'sending') {
    return nowMs - sendUpdatedAtMs(row) >= STALE_SENDING_MS
  }
  return false
}

/**
 * Cron may deliver this row (orphan, or workflow-owned but past grace after notBefore).
 * Primary path remains the durable workflow; cron is the safety net.
 */
export function isCronDeliverable(row: ScheduledSend, nowMs: number = Date.now()): boolean {
  if (!isDueForDelivery(row, nowMs)) return false
  if (!row.workflowRunId) return true
  if (row.status === 'sending') return true
  const notBeforeMs = Date.parse(row.notBefore)
  if (Number.isNaN(notBeforeMs)) return true
  return nowMs - notBeforeMs >= WORKFLOW_ORPHAN_GRACE_MS
}

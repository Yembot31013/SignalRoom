import { getKv } from '@/lib/kv'
import { getLead, keys, saveLead } from '@/lib/repos'
import { getScheduledSend, listWorkspaceSends, saveScheduledSend } from '@/lib/repos/send-repo'
import { nowIso, type ScheduledSend } from '@/lib/schemas'

const CANCELABLE = new Set(['queued', 'deferred', 'sending'])

export type CancelSendResult = {
  ok: boolean
  sendId: string
  status?: ScheduledSend['status']
  note: string
}

/**
 * Stop one outbound send before it goes out. Marks blocked and clears lead.autoReply.
 * Workflows that wake later will no-op on blocked rows.
 */
export async function cancelScheduledSend(
  workspaceId: string,
  sendId: string,
  reason = 'Cancelled by operator',
): Promise<CancelSendResult> {
  const row = await getScheduledSend(sendId)
  if (!row || row.workspaceId !== workspaceId) {
    return { ok: false, sendId, note: 'Send not found in this workspace.' }
  }
  if (row.status === 'sent') {
    return { ok: false, sendId, status: row.status, note: 'Already sent — cannot cancel.' }
  }
  if (row.status === 'blocked') {
    return { ok: true, sendId, status: 'blocked', note: 'Already cancelled.' }
  }
  if (!CANCELABLE.has(row.status) && row.status !== 'failed') {
    return { ok: false, sendId, status: row.status, note: `Cannot cancel status=${row.status}.` }
  }

  const next = await saveScheduledSend({
    ...row,
    status: 'blocked',
    reason,
  })
  await clearLeadAutoReply(row.leadId)
  return {
    ok: true,
    sendId: next.id,
    status: next.status,
    note: 'Outbound cancelled — it will not send.',
  }
}

/** Stop queued sends for one lead. Used when the operator deletes our message on WhatsApp. */
export async function cancelQueuedSendsForLead(
  lead: { id: string; workspaceId: string },
  reason: string,
): Promise<number> {
  const sends = await listWorkspaceSends(lead.workspaceId)
  let cancelled = 0
  for (const row of sends) {
    if (row.leadId !== lead.id || !CANCELABLE.has(row.status)) continue
    const result = await cancelScheduledSend(lead.workspaceId, row.id, reason)
    if (result.ok && result.status === 'blocked') cancelled += 1
  }
  return cancelled
}

/** Cancel every queued / deferred / in-flight send for the workspace. */
export async function cancelAllQueuedSends(
  workspaceId: string,
  reason = 'Queue cleared by operator',
): Promise<{ cancelled: number; skipped: number; sendIds: string[] }> {
  const byId = new Map<string, ScheduledSend>()
  for (const row of await listWorkspaceSends(workspaceId)) {
    byId.set(row.id, row)
  }
  // Sweep global due-queue orphans that still belong to this workspace
  // (can happen after a partial listener delete).
  const kv = getKv()
  const dueIds = await kv.smembers(keys.sendDue())
  for (const sendId of dueIds) {
    if (byId.has(sendId)) continue
    const row = await getScheduledSend(sendId)
    if (!row || row.workspaceId !== workspaceId) continue
    byId.set(row.id, row)
    // Re-index so future listWorkspaceSends sees it.
    await kv.sadd(keys.workspaceSends(workspaceId), row.id)
  }

  let cancelled = 0
  let skipped = 0
  const sendIds: string[] = []
  for (const row of byId.values()) {
    if (!CANCELABLE.has(row.status)) {
      skipped += 1
      continue
    }
    const result = await cancelScheduledSend(workspaceId, row.id, reason)
    if (result.ok && result.status === 'blocked') {
      cancelled += 1
      sendIds.push(row.id)
    } else {
      skipped += 1
    }
  }
  return { cancelled, skipped, sendIds }
}

async function clearLeadAutoReply(leadId: string | undefined): Promise<void> {
  if (!leadId) return
  const lead = await getLead(leadId)
  if (!lead?.autoReply) return
  await saveLead({
    ...lead,
    autoReply: undefined,
    timestamp: nowIso(),
  })
}

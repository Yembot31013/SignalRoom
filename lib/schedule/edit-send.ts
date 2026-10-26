import { createId } from '@/lib/ids'
import { getLead, saveLead } from '@/lib/repos'
import { requireWorkspaceSchedule } from '@/lib/repos/schedule-repo'
import { getScheduledSend, listWorkspaceSends, saveScheduledSend } from '@/lib/repos/send-repo'
import { nextSendSlot } from '@/lib/schedule/next-slot'
import type { SendUrgency } from '@/lib/schedule/send-urgency'
import { nowIso, type Lead, type ScheduledSend } from '@/lib/schemas'

const EDITABLE = new Set(['queued', 'deferred'])

export type UpdateScheduledSendResult = {
  ok: boolean
  send?: ScheduledSend
  note: string
}

/**
 * Patch a queued outbound send's body and/or send time.
 * Syncs lead.autoReply / currentDraft when the send is tied to a lead.
 */
export async function updateScheduledSend(input: {
  workspaceId: string
  sendId: string
  /** Optional listener scope — reject if the send belongs elsewhere. */
  listenerId?: string
  body?: string
  /** Absolute ISO time. Ignored when urgency is set without an explicit notBefore. */
  notBefore?: string
  /** Recompute notBefore via the recipient's local send window. */
  urgency?: SendUrgency
  reason: string
}): Promise<UpdateScheduledSendResult> {
  const row = await getScheduledSend(input.sendId)
  if (!row || row.workspaceId !== input.workspaceId) {
    return { ok: false, note: 'Send not found in this workspace.' }
  }
  if (input.listenerId && row.listenerId !== input.listenerId) {
    return { ok: false, note: 'Send is not on this listener.' }
  }
  if (!EDITABLE.has(row.status)) {
    return {
      ok: false,
      note: `Cannot edit status=${row.status}. Only queued/deferred sends can change.`,
    }
  }

  const nextBody = input.body !== undefined ? input.body.trim() : row.body
  if (nextBody.length < 8) {
    return { ok: false, note: 'Body must be at least 8 characters.' }
  }

  let nextNotBefore = row.notBefore
  if (input.notBefore) {
    const parsed = Date.parse(input.notBefore)
    if (Number.isNaN(parsed)) {
      return { ok: false, note: 'notBefore must be a valid ISO timestamp.' }
    }
    nextNotBefore = new Date(parsed).toISOString()
  } else if (input.urgency) {
    const schedule = await requireWorkspaceSchedule(input.workspaceId)
    const lead = row.leadId ? await getLead(row.leadId) : null
    nextNotBefore = nextSendSlot({
      windows: schedule.windows,
      handle: lead?.handle ?? row.to,
      phone: lead?.phone ?? row.to,
      urgency: input.urgency,
    })
  }

  const changedBody = nextBody !== row.body
  const changedWhen = nextNotBefore !== row.notBefore
  if (!changedBody && !changedWhen) {
    return { ok: true, send: row, note: 'No changes — body and time already match.' }
  }

  const next = await saveScheduledSend({
    ...row,
    body: nextBody,
    notBefore: nextNotBefore,
    status: 'queued',
    reason: input.reason.slice(0, 240),
    updatedAt: nowIso(),
  })

  if (row.leadId) {
    await syncLeadFromSend(row.leadId, next, {
      changedBody,
      changedWhen,
      reason: input.reason,
    })
  }

  const bits = [
    changedBody ? 'body updated' : null,
    changedWhen ? `time → ${next.notBefore}` : null,
  ].filter(Boolean)
  return {
    ok: true,
    send: next,
    note: `Scheduled send updated (${bits.join(', ')}).`,
  }
}

const HOLDABLE = new Set(['queued', 'deferred'])

/** Freeze or release every queued send on this lead. A held send is not due. */
export async function setLeadOutboundHold(lead: Lead, held: boolean): Promise<number> {
  const sends = await listWorkspaceSends(lead.workspaceId)
  let changed = 0
  for (const row of sends) {
    if (row.leadId !== lead.id || !HOLDABLE.has(row.status)) continue
    if (Boolean(row.held) === held) continue
    await saveScheduledSend({
      ...row,
      held,
      updatedAt: nowIso(),
      reason: held ? 'Held while the operator edits' : row.reason,
    })
    changed += 1
  }
  return changed
}

async function syncLeadFromSend(
  leadId: string,
  send: ScheduledSend,
  meta: { changedBody: boolean; changedWhen: boolean; reason: string },
): Promise<void> {
  const lead = await getLead(leadId)
  if (!lead) return

  const noteText = [
    meta.changedBody ? 'Edited scheduled reply body' : null,
    meta.changedWhen ? `Rescheduled to ${send.notBefore}` : null,
    meta.reason ? `(${meta.reason.slice(0, 120)})` : null,
  ]
    .filter(Boolean)
    .join(' ')

  await saveLead({
    ...lead,
    currentDraft: send.body,
    autoReply: { scheduledAt: send.notBefore, draft: send.body },
    notes: [
      ...lead.notes,
      {
        id: createId('note'),
        author: 'system',
        text: noteText || `Scheduled send ${send.id} updated.`,
        time: nowIso(),
      },
    ].slice(-40),
  })
}

import { composeHeuristicOutreachDraft } from '@/lib/agent/outreach-voice'
import { createId } from '@/lib/ids'
import { getKv } from '@/lib/kv'
import { listLeads, saveLead } from '@/lib/repos'
import { keys } from '@/lib/repos/keys'
import { requireWorkspaceSchedule } from '@/lib/repos/schedule-repo'
import { listWorkspaceSends, saveScheduledSend } from '@/lib/repos/send-repo'
import { getWorkspace } from '@/lib/repos/workspace-repo'
import { nextSendSlot } from '@/lib/schedule/next-slot'
import { nowIso, type Lead, type ScheduledSend } from '@/lib/schemas'

const SYSTEM_SENDERS = new Set(['agent', 'system', 'me'])

export function lastOutboundAt(lead: Lead): number | null {
  for (let i = lead.messages.length - 1; i >= 0; i--) {
    const row = lead.messages[i]
    if (row && SYSTEM_SENDERS.has(row.sender)) {
      const ts = Date.parse(row.time)
      return Number.isNaN(ts) ? null : ts
    }
  }
  return null
}

export function leadHasInboundReply(lead: Lead): boolean {
  return lead.messages.some((row) => row.sender === 'lead')
}

export function isQuietForFollowUp(
  lead: Lead,
  opts: { quietDays: number; maxFollowUps: number; now?: Date },
): boolean {
  if ((lead.leadApproval ?? 'pending') !== 'approved') return false
  if (lead.inboxStatus !== 'sent') return false
  if (leadHasInboundReply(lead)) return false
  const followUps = lead.followUpCount ?? 0
  if (followUps >= opts.maxFollowUps) return false
  const lastOut = lastOutboundAt(lead)
  if (lastOut == null) return false
  const quietMs = opts.quietDays * 24 * 60 * 60 * 1000
  const now = (opts.now ?? new Date()).getTime()
  return now - lastOut >= quietMs
}

export function buildFollowUpDraft(lead: Lead, offerLine?: string): string {
  const pain =
    lead.signalQuote?.trim() ||
    lead.outreachDirection?.trim() ||
    lead.preview?.trim() ||
    'your note'
  return composeHeuristicOutreachDraft({
    memberName: lead.name,
    pain: pain.slice(0, 90),
    signalQuote: lead.signalQuote?.slice(0, 100),
    stage: 'followup',
    offerLine,
  })
}

export async function hasPendingOutbound(leadId: string, workspaceId: string): Promise<boolean> {
  const sends = await listWorkspaceSends(workspaceId)
  return sends.some(
    (row) =>
      row.leadId === leadId &&
      (row.status === 'queued' || row.status === 'deferred' || row.status === 'sending'),
  )
}

/** After a successful outbound, park the next quiet follow-up if under the cap. */
export async function scheduleNextQuietFollowUp(input: {
  lead: Lead
}): Promise<ScheduledSend | null> {
  const schedule = await requireWorkspaceSchedule(input.lead.workspaceId)
  const maxFollowUps = schedule.maxFollowUps ?? 2
  const quietDays = schedule.quietFollowUpDays ?? 5
  // Caller increments followUpCount before invoking when a follow-up just sent.
  const followUpsDone = input.lead.followUpCount ?? 0

  if (followUpsDone >= maxFollowUps) return null
  if (leadHasInboundReply(input.lead)) return null

  const workspace = await getWorkspace(input.lead.workspaceId)
  const offerLine =
    workspace?.docs.positioning.oneLiner.value?.trim() ||
    workspace?.docs.positioning.solution.value?.trim() ||
    undefined

  const draft = buildFollowUpDraft(input.lead, offerLine)
  const from = new Date(Date.now() + quietDays * 24 * 60 * 60 * 1000)
  const notBefore = nextSendSlot({
    windows: schedule.windows,
    handle: input.lead.handle,
    phone: input.lead.phone,
    from,
  })
  const to = input.lead.phone.trim() || input.lead.handle.trim()

  return saveScheduledSend({
    id: createId('snd'),
    workspaceId: input.lead.workspaceId,
    listenerId: input.lead.listenerId,
    leadId: input.lead.id,
    ...(input.lead.memberId ? { memberId: input.lead.memberId } : {}),
    channel: input.lead.channel,
    kind: 'direct',
    purpose: 'follow-up',
    to,
    body: draft,
    status: 'queued',
    notBefore,
    reason: `Quiet follow-up #${followUpsDone + 1} after ${quietDays} quiet day(s)`,
    createdAt: nowIso(),
  })
}

/**
 * Safety net: scan approved "sent" threads that went quiet with no follow-up queued yet.
 */
export async function enqueueQuietFollowUps(limit = 40): Promise<{
  scanned: number
  queued: number
}> {
  const kv = getKv()
  const workspaceIds = await kv.smembers(keys.allWorkspaces())
  let scanned = 0
  let queued = 0

  for (const workspaceId of workspaceIds) {
    if (queued >= limit) break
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
      if (queued >= limit) break
      scanned += 1
      if (!isQuietForFollowUp(lead, { quietDays, maxFollowUps })) continue
      if (await hasPendingOutbound(lead.id, workspaceId)) continue

      const draft = buildFollowUpDraft(lead, offerLine)
      const notBefore = nextSendSlot({
        windows: schedule.windows,
        handle: lead.handle,
        phone: lead.phone,
      })
      const to = lead.phone.trim() || lead.handle.trim()
      await saveScheduledSend({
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
        reason: `Quiet follow-up after ${quietDays} quiet day(s)`,
        createdAt: nowIso(),
      })
      await saveLead({
        ...lead,
        threadLabel: 'Reply scheduled',
        autoReply: { scheduledAt: notBefore, draft },
        notes: [
          ...lead.notes,
          {
            id: createId('note'),
            author: 'system',
            text: `Quiet follow-up queued for ${notBefore}.`,
            time: nowIso(),
          },
        ].slice(-40),
      })
      queued += 1
    }
  }

  return { scanned, queued }
}

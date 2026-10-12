import { FatalError, sleep } from 'workflow'
import { createId } from '@/lib/ids'
import { getLead, saveLead } from '@/lib/repos'
import { requireWorkspaceSchedule } from '@/lib/repos/schedule-repo'
import { getScheduledSend, saveScheduledSend } from '@/lib/repos/send-repo'
import { getWorkspace } from '@/lib/repos/workspace-repo'
import { deliverScheduledSend } from '@/lib/schedule/deliver-send'
import { nextSendSlot } from '@/lib/schedule/next-slot'
import { urgencyForPurpose } from '@/lib/schedule/send-urgency'
import {
  buildFollowUpDraft,
  hasPendingOutbound,
  lastOutboundAt,
  leadHasInboundReply,
} from '@/lib/schedule/quiet-followups'
import { nowIso } from '@/lib/schemas'

export type OutreachLeadInput = {
  leadId: string
  firstSendId: string
}

/**
 * Durable per-lead outreach: wait for local send window → first DM →
 * quiet follow-ups (sleep days, cancel if they reply).
 */
export async function outreachLeadWorkflow(input: OutreachLeadInput) {
  'use workflow'

  const first = await deliverWhenDue(input.firstSendId)
  if (first.status !== 'sent') {
    return { leadId: input.leadId, outcome: first.status, followUpsSent: 0 }
  }

  let followUpsSent = 0
  while (true) {
    const next = await prepareQuietFollowUpSend(input.leadId)
    if (!next) break

    await sleepUntilIso(next.notBefore)
    const delivered = await deliverWhenDue(next.sendId)
    if (delivered.status === 'cancelled') {
      return { leadId: input.leadId, outcome: 'replied', followUpsSent }
    }
    if (delivered.status !== 'sent') {
      return { leadId: input.leadId, outcome: delivered.status, followUpsSent }
    }
    followUpsSent += 1
  }

  return { leadId: input.leadId, outcome: 'complete', followUpsSent }
}

async function deliverWhenDue(sendId: string) {
  const gate = await loadSendGate(sendId)
  if (gate.kind === 'done') return { status: gate.status, sendId }
  if (gate.kind === 'sleep') {
    await sleep(new Date(gate.notBefore))
  }
  return deliverSendStep(sendId)
}

async function loadSendGate(sendId: string) {
  'use step'

  const row = await getScheduledSend(sendId)
  if (!row) throw new FatalError(`Scheduled send missing: ${sendId}`)
  if (row.status === 'sent') return { kind: 'done' as const, status: 'sent' as const }
  if (row.status === 'blocked') return { kind: 'done' as const, status: 'cancelled' as const }

  const wakeAt = Date.parse(row.notBefore)
  if (!Number.isNaN(wakeAt) && wakeAt > Date.now() + 1_000) {
    return { kind: 'sleep' as const, notBefore: row.notBefore }
  }
  return { kind: 'ready' as const }
}

async function deliverSendStep(sendId: string) {
  'use step'
  const result = await deliverScheduledSend(sendId)
  return { status: result.status, sendId }
}

async function sleepUntilIso(iso: string) {
  const wakeAt = Date.parse(iso)
  if (!Number.isNaN(wakeAt) && wakeAt > Date.now() + 1_000) {
    await sleep(new Date(wakeAt))
  }
}

async function prepareQuietFollowUpSend(leadId: string) {
  'use step'

  const lead = await getLead(leadId)
  if (!lead) return null
  if (leadHasInboundReply(lead) || lead.inboxStatus === 'needs-reply') return null
  if ((lead.leadApproval ?? 'pending') !== 'approved') return null
  if (await hasPendingOutbound(lead.id, lead.workspaceId)) return null

  const schedule = await requireWorkspaceSchedule(lead.workspaceId)
  const quietDays = schedule.quietFollowUpDays ?? 5
  const maxFollowUps = schedule.maxFollowUps ?? 2
  if ((lead.followUpCount ?? 0) >= maxFollowUps) return null

  const lastOut = lastOutboundAt(lead)
  if (lastOut == null) return null

  const from = new Date(lastOut + quietDays * 24 * 60 * 60 * 1000)
  const workspace = await getWorkspace(lead.workspaceId)
  const offerLine =
    workspace?.docs.positioning.oneLiner.value?.trim() ||
    workspace?.docs.positioning.solution.value?.trim() ||
    undefined
  const draft = buildFollowUpDraft(lead, offerLine)
  const notBefore = nextSendSlot({
    windows: schedule.windows,
    handle: lead.handle,
    phone: lead.phone,
    from: from.getTime() > Date.now() ? from : new Date(),
    urgency: urgencyForPurpose('follow-up'),
  })
  const to = lead.phone.trim() || lead.handle.trim()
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
  await saveLead({
    ...lead,
    threadLabel: 'Reply scheduled',
    autoReply: { scheduledAt: notBefore, draft },
    notes: [
      ...lead.notes,
      {
        id: createId('note'),
        author: 'system',
        text: `Quiet follow-up queued for ${notBefore} (workflow).`,
        time: nowIso(),
      },
    ].slice(-40),
  })
  return { sendId: send.id, notBefore: send.notBefore }
}

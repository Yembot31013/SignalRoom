import { FatalError, sleep } from 'workflow'
import { getLead } from '@/lib/repos'
import { getScheduledSend } from '@/lib/repos/send-repo'
import { deliverScheduledSend } from '@/lib/schedule/deliver-send'
import { queueQuietFollowUpForLead } from '@/lib/schedule/ensure-quiet-followup'
import { leadHasInboundReply } from '@/lib/schedule/quiet-followups'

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

  const queued = await queueQuietFollowUpForLead(leadId)
  if (!queued.queued || !queued.send) return null
  return { sendId: queued.send.id, notBefore: queued.send.notBefore }
}

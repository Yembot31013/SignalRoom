import { composeHeuristicOutreachDraft } from '@/lib/agent/outreach-voice'
import { listWorkspaceSends } from '@/lib/repos/send-repo'
import type { Lead } from '@/lib/schemas'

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

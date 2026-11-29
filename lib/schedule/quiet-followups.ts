import { composeHeuristicOutreachDraft } from '@/lib/agent/outreach-voice'
import { usableSignalText } from '@/lib/agent/usable-signal-text'
import { leadSignalRole } from '@/lib/leads/lead-signal-role'
import { listWorkspaceSends } from '@/lib/repos/send-repo'
import type { Lead, ProjectDocs } from '@/lib/schemas'

/** Real channel outbound only — system badges are not DMs. */
const OUTBOUND_SENDERS = new Set(['agent', 'me'])

export function lastOutboundAt(lead: Lead): number | null {
  for (let i = lead.messages.length - 1; i >= 0; i--) {
    const row = lead.messages[i]
    if (row && OUTBOUND_SENDERS.has(row.sender)) {
      const ts = Date.parse(row.time)
      return Number.isNaN(ts) ? null : ts
    }
  }
  return null
}

export function leadHasInboundReply(lead: Lead): boolean {
  return lead.messages.some((row) => row.sender === 'lead' && !row.deletedAt)
}

export type QuietFollowUpSkipReason =
  | 'not_approved'
  | 'not_sent_status'
  | 'has_inbound_reply'
  | 'max_follow_ups'
  | 'no_outbound'
  | 'still_in_quiet_window'

export function diagnoseQuietForFollowUp(
  lead: Lead,
  opts: { quietDays: number; maxFollowUps: number; now?: Date },
): { ok: true } | { ok: false; reason: QuietFollowUpSkipReason } {
  if ((lead.leadApproval ?? 'pending') !== 'approved') {
    return { ok: false, reason: 'not_approved' }
  }
  if (lead.inboxStatus !== 'sent') {
    return { ok: false, reason: 'not_sent_status' }
  }
  if (leadHasInboundReply(lead)) {
    return { ok: false, reason: 'has_inbound_reply' }
  }
  const followUps = lead.followUpCount ?? 0
  if (followUps >= opts.maxFollowUps) {
    return { ok: false, reason: 'max_follow_ups' }
  }
  const lastOut = lastOutboundAt(lead)
  if (lastOut == null) {
    return { ok: false, reason: 'no_outbound' }
  }
  const quietMs = opts.quietDays * 24 * 60 * 60 * 1000
  const now = (opts.now ?? new Date()).getTime()
  if (now - lastOut < quietMs) {
    return { ok: false, reason: 'still_in_quiet_window' }
  }
  return { ok: true }
}

export function isQuietForFollowUp(
  lead: Lead,
  opts: { quietDays: number; maxFollowUps: number; now?: Date },
): boolean {
  return diagnoseQuietForFollowUp(lead, opts).ok
}

export function buildFollowUpDraft(
  lead: Lead,
  offerLine?: string,
  options?: { softAsset?: string; docs?: ProjectDocs | null },
): string {
  // Sales OS cadence=quiet — short bump, soft CTA, no calendar (stage=followup).
  const signalRole =
    leadSignalRole(lead) ||
    lead.reasons.find((row) => /^(provider|requester|fleet|shipper|unclear)$/i.test(row)) ||
    undefined
  const voiceRole =
    signalRole === 'requester' ? 'shipper' : signalRole === 'provider' ? 'fleet' : signalRole
  const pain = usableSignalText(
    lead.signalQuote || lead.outreachDirection || lead.preview,
    'your note',
  )
  // Requesters are a contact ask, not a product bump — never attach the pitch clip.
  const softAsset =
    typeof signalRole === 'string' && /^(requester|shipper)$/i.test(signalRole)
      ? undefined
      : options?.softAsset?.trim()
  // Prefer a Verified claim snippet as light value when brief offer is thin.
  const verified =
    options?.docs?.product?.proofClaims?.find((row) => row.status === 'Verified')?.claim?.trim()
  const offer =
    offerLine?.trim() ||
    (verified ? `teams see results like: ${verified.slice(0, 80)}` : undefined)
  return composeHeuristicOutreachDraft({
    memberName: lead.name,
    pain: pain.slice(0, 90),
    signalQuote: usableSignalText(lead.signalQuote, ''),
    company: lead.company,
    role: lead.role,
    signalRole: voiceRole,
    stage: 'followup',
    offerLine: offer,
    ...(softAsset ? { softAsset } : {}),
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

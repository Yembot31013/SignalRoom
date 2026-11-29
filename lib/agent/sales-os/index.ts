/**
 * Native Sales OS — chat craft + cadence + evidence + soft Challenger.
 * Niche facts come from Project Docs + learnings; this module never invents offers.
 */

import type { OutreachStage } from '@/lib/agent/outreach-voice'
import type { ProjectDocs } from '@/lib/schemas'

export type SalesOsStage = 'first' | 'quiet' | 'engaged' | 'hot' | 'booking'

export type SalesOsContext = {
  docs?: ProjectDocs | null
  stage?: OutreachStage | SalesOsStage
  channel?: 'whatsapp' | 'telegram'
  /** Mind role. Requesters collect a contact; they do not get the pitch clip. */
  signalRole?: string | null
  /** Pitch file is already on the thread. Next step is an answer plus a session link. */
  videoDelivered?: boolean
}

function isRequesterRole(signalRole?: string | null): boolean {
  const role = (signalRole ?? '').trim().toLowerCase()
  return role === 'requester' || role === 'shipper'
}

/** Map outreach / inbox stages onto Sales OS cadence labels. */
export function resolveSalesOsStage(
  stage?: OutreachStage | SalesOsStage | null,
): SalesOsStage {
  if (stage === 'followup' || stage === 'quiet') return 'quiet'
  if (stage === 'reply' || stage === 'engaged') return 'engaged'
  if (stage === 'hot') return 'hot'
  if (stage === 'booking') return 'booking'
  return 'first'
}

/** Only Verified claims may be stated as fact. */
export function verifiedProofClaims(docs?: ProjectDocs | null): string[] {
  const rows = docs?.product?.proofClaims ?? []
  return rows
    .filter((row) => row.status === 'Verified' && row.claim.trim())
    .map((row) => row.claim.trim())
}

export function softChallengerEnabled(docs?: ProjectDocs | null): boolean {
  return Boolean(docs?.playbook?.softChallengerEnabled)
}

export function insightHook(docs?: ProjectDocs | null): string {
  return docs?.voice?.insightHook?.value?.trim() || ''
}

/**
 * Lean Sales OS prompt fragment. Soft Challenger / verified claims / docs objections
 * only appear when configured — avoids “Soft Challenger: off” bloat on every turn.
 */
export function salesOsInstructions(ctx: SalesOsContext): string {
  const stage = resolveSalesOsStage(ctx.stage)
  const requester = isRequesterRole(ctx.signalRole)
  const docs = ctx.docs
  const verified = verifiedProofClaims(docs)
  const challengerOn = softChallengerEnabled(docs)
  const hook = insightHook(docs)

  const lines = [
    'Sales OS (Operator learnings still win on conflict):',
    requester
      ? '- One idea per message. This lead is a requester: ask if they already got help and take that contact. No pitch video, no calendar.'
      : '- One idea per message. Earn a reply before deepening. Soft CTA. Video before calendar. Never invent prices, customers, or partners.',
    cadenceLine(stage, requester, Boolean(ctx.videoDelivered) && !requester),
    evidenceLine(verified),
    challengerLine(challengerOn, hook, stage),
    objectionLine(docs, requester),
  ]
  return lines.filter(Boolean).join('\n')
}

function cadenceLine(stage: SalesOsStage, requester: boolean, videoDelivered: boolean): string {
  if (requester) {
    switch (stage) {
      case 'first':
        return '- Cadence=first: ask if they got help yet. If yes, ask for the number. No video. No calendar.'
      case 'quiet':
        return '- Cadence=quiet: one check — did someone already help? If yes, take the number. If not, offer to close. No clip.'
      case 'engaged':
      case 'hot':
        return '- Cadence=engaged: if they found someone, take the contact. If still looking, one short check. No pitch video.'
      case 'booking':
        return '- Cadence=booking: still no calendar. Thank them and take the contact number if they have it.'
      default:
        return ''
    }
  }
  switch (stage) {
    case 'first':
      return '- Cadence=first: light value + soft ask. No calendar. No deep pitch dump.'
    case 'quiet':
      return '- Cadence=quiet: shorter bump; yes or clear no; still no calendar. Offer a short clip if ready.'
    case 'engaged':
      return videoDelivered
        ? '- Cadence=engaged: the pitch video is already sent. Do not send another. Answer in one or two lines, then one booking link so they can book a session and ask questions.'
        : '- Cadence=engaged: answer briefly; prefer video / one concrete idea before any booking link. If they go quiet on our last message, one short check-in then stop — do not re-pitch.'
    case 'hot':
      return '- Cadence=hot: concrete detail; booking only if they ask for a call/meeting.'
    case 'booking':
      return '- Cadence=booking: they clearly asked for a call/meeting — one booking link is OK once.'
    default:
      return ''
  }
}

function evidenceLine(verified: string[]): string {
  if (verified.length === 0) {
    return '- Evidence: never state proof/metrics as fact unless listed as Verified claims in the brief.'
  }
  return [
    '- Evidence (Verified only — never upgrade Inferred/Unknown):',
    ...verified.slice(0, 6).map((claim) => `  • ${claim}`),
  ].join('\n')
}

function challengerLine(
  enabled: boolean,
  hook: string,
  stage: SalesOsStage,
): string {
  if (!enabled) return ''
  if (!hook) {
    return '- Soft Challenger on but insightHook empty — skip reframe; stay peer-soft.'
  }
  if (stage === 'first' || stage === 'quiet') {
    return `- Soft Challenger: at most one sharp reframe — “${clamp(hook, 160)}” — then a soft ask. Never hard take-control.`
  }
  return `- Soft Challenger insight (“${clamp(hook, 120)}”) — use only if it clarifies their question.`
}

/** Generic objection micro-moves; optional docs.voice.objections body. */
function objectionLine(docs: ProjectDocs | null | undefined, requester: boolean): string {
  const fromDocs = docs?.voice?.objections?.value?.trim()
  const lines = [
    requester
      ? '- Objections: one short reply, then ask for the contact number if they have one. No clip.'
      : '- Objections (one short chat reply, then soft ask): price→outcome from brief; status quo→one gap; competitor→Verified diffs only; timing→async clip + door open.',
  ]
  if (fromDocs) {
    lines.push(`- Workspace objection notes: ${clamp(fromDocs, 280)}`)
  }
  return lines.join('\n')
}

function clamp(value: string, max: number): string {
  const trimmed = value.trim()
  if (trimmed.length <= max) return trimmed
  return `${trimmed.slice(0, max).trim()}…`
}

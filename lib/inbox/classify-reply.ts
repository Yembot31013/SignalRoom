import { isSemanticThreadLabel } from '@/lib/inbox/thread-labels'
import type { ThreadLabel } from '@/lib/schemas'

export type ReplyClass =
  | 'hot'
  | 'interested'
  | 'not_interested'
  | 'out_of_office'
  | 'wrong_number'
  | 'neutral'

/**
 * Keyword fallback only. The live inbound path asks the model
 * (`classifyInboundReply`) and uses this when no model is available.
 * Fixed catalog only — never invent free-form statuses.
 */
export function classifyLeadReply(text: string): ReplyClass {
  const raw = text.replace(/\s+/g, ' ').trim()
  if (!raw) return 'neutral'
  const lower = raw.toLowerCase()

  if (
    /\bout of (the )?office\b/.test(lower) ||
    /\bon leave\b/.test(lower) ||
    /\bcurrently (away|out)\b/.test(lower) ||
    /\bwill return on\b/.test(lower) ||
    /\bon business travel\b/.test(lower) ||
    /\bi am currently out\b/.test(lower)
  ) {
    return 'out_of_office'
  }

  if (
    /\bno longer (with|affiliated|works?)\b/.test(lower) ||
    /\bemail changed\b/.test(lower) ||
    /\bplease (address|refer|contact).{0,40}(instead|going forward|@)\b/.test(lower) ||
    /\bwrong (person|email|address|number)\b/.test(lower) ||
    /\bnot the right (person|contact|number)\b/.test(lower) ||
    /\bwrong (phone|line)\b/.test(lower)
  ) {
    return 'wrong_number'
  }

  // Explicit declines before interest (so "not interested" is not Hot).
  if (
    /\bnot interested\b/.test(lower) ||
    /\bno thank(s| you)\b/.test(lower) ||
    /\bplease remove\b/.test(lower) ||
    /\bunsubscribe\b/.test(lower) ||
    /\bwe do not\b/.test(lower) ||
    /\bwe don't\b/.test(lower) ||
    /\bdon't (do|need|want)\b/.test(lower) ||
    /\bstop (emailing|messaging|contacting)\b/.test(lower)
  ) {
    return 'not_interested'
  }

  // Strong interest → Hot.
  if (
    /\binterested\b/.test(lower) ||
    /\bsounds interesting\b/.test(lower) ||
    /\bthat would be great\b/.test(lower) ||
    /\bmore details?\b/.test(lower) ||
    /\bshare (more|your ideas|the)\b/.test(lower) ||
    /\bpls? (share|shear|send)\b/.test(lower) ||
    /\blet'?s talk\b/.test(lower) ||
    /\bschedule\b/.test(lower) ||
    /\bfinancial implications?\b/.test(lower) ||
    /\bpricing\b/.test(lower) ||
    /\bhow much\b/.test(lower) ||
    /\bwhere (are you|is your company) based\b/.test(lower) ||
    /\bopen to\b/.test(lower) ||
    /\bhave an opening\b/.test(lower) ||
    /\bwould like to (see|know|hear)\b/.test(lower) ||
    /\bkindly share\b/.test(lower) ||
    /\btell me (more|in detail)\b/.test(lower) ||
    /\bdispatch tool\b/.test(lower)
  ) {
    return 'hot'
  }

  // Softer affirmatives / category fit → Interested (still under needs-reply lane).
  if (
    /\bwe'?re into\b/.test(lower) ||
    /\bi'?m into\b/.test(lower) ||
    /\byes[,.]?\s+(we'?re|i'?m|i am|we are)\b/.test(lower) ||
    /\byes[,.]?\s+we\b/.test(lower) ||
    /\bsounds good\b/.test(lower) ||
    /\bthat works\b/.test(lower) ||
    /\bgo ahead\b/.test(lower)
  ) {
    return 'interested'
  }

  if (/^(no|nope|nah)([,.!\s]|$)/i.test(raw)) {
    return 'not_interested'
  }

  return 'neutral'
}

/** Map a reply class onto durable semantic labels (never pipeline Needs reply / Sent). */
export function labelForReplyClass(kind: ReplyClass): {
  threadLabel?: ThreadLabel
  flaggedAsHot?: boolean
} {
  if (kind === 'hot') return { threadLabel: 'Hot', flaggedAsHot: true }
  if (kind === 'interested') return { threadLabel: 'Interested', flaggedAsHot: false }
  if (kind === 'not_interested') return { threadLabel: 'Not interested', flaggedAsHot: false }
  if (kind === 'out_of_office') return { threadLabel: 'Out of office', flaggedAsHot: false }
  if (kind === 'wrong_number') return { threadLabel: 'Wrong number', flaggedAsHot: false }
  return {}
}

/** Only Demo Booked is frozen — Reply scheduled must yield to Hot / Not interested / etc. */
const PROTECTED_LABELS = new Set<ThreadLabel>(['Demo Booked'])

/** Semantic labels that stick across outbound / neutral follow-ups. */
const STICKY_LABELS = new Set<ThreadLabel>([
  'Demo Booked',
  'Hot',
  'Interested',
  'Out of office',
  'Not interested',
  'Wrong number',
])

/** Ephemeral — clear once the outbound actually lands (or fails and is retried). */
const EPHEMERAL_OUTBOUND_LABELS = new Set<ThreadLabel>(['Reply scheduled', 'Send failed'])

/**
 * After an inbound lead message: keep Demo Booked, else apply the reply class.
 * Neutral replies keep an existing semantic label.
 * Pipeline lane (needs-reply / got-reply / sent) lives on inboxStatus — not threadLabel.
 */
export function resolveThreadLabelForClass(input: {
  previousLabel: ThreadLabel
  fallbackLabel: ThreadLabel
  kind: ReplyClass
}): { threadLabel: ThreadLabel; flaggedAsHot?: boolean } {
  if (PROTECTED_LABELS.has(input.previousLabel)) {
    return { threadLabel: input.previousLabel }
  }
  const mapped = labelForReplyClass(input.kind)
  if (mapped.threadLabel) {
    return {
      threadLabel: mapped.threadLabel,
      ...(mapped.flaggedAsHot !== undefined ? { flaggedAsHot: mapped.flaggedAsHot } : {}),
    }
  }
  if (isSemanticThreadLabel(input.previousLabel) || STICKY_LABELS.has(input.previousLabel)) {
    return {
      threadLabel: input.previousLabel,
      ...(input.previousLabel === 'Hot' ? { flaggedAsHot: true } : { flaggedAsHot: false }),
    }
  }
  return { threadLabel: input.previousLabel || input.fallbackLabel }
}

/** Keyword path. Live webhooks use classifyInboundReply, then resolveThreadLabelForClass. */
export function resolveThreadLabelAfterInbound(input: {
  previousLabel: ThreadLabel
  fallbackLabel: ThreadLabel
  replyText: string
}): { threadLabel: ThreadLabel; flaggedAsHot?: boolean } {
  return resolveThreadLabelForClass({
    previousLabel: input.previousLabel,
    fallbackLabel: input.fallbackLabel,
    kind: classifyLeadReply(input.replyText),
  })
}

/** After our outbound message: keep sticky semantic labels; clear ephemeral queue/fail pills. */
export function resolveThreadLabelAfterOutbound(input: {
  previousLabel: ThreadLabel
  fallbackLabel: ThreadLabel
}): ThreadLabel {
  if (EPHEMERAL_OUTBOUND_LABELS.has(input.previousLabel)) {
    return input.fallbackLabel
  }
  if (STICKY_LABELS.has(input.previousLabel) || isSemanticThreadLabel(input.previousLabel)) {
    return input.previousLabel
  }
  return input.previousLabel || input.fallbackLabel
}

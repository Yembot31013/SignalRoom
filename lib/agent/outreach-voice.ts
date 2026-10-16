/**
 * Shared outreach voice for WhatsApp / Telegram 1:1 drafts.
 * Pattern: short clean pitches — personal hook, one value line, soft CTA.
 */

import { toChatPunctuation, usableSignalText } from '@/lib/agent/usable-signal-text'

export type OutreachStage = 'first' | 'followup' | 'reply'

export type OutreachDraftInput = {
  memberName: string
  pain: string
  signalQuote?: string
  company?: string
  role?: string
  stage?: OutreachStage
  /** One-line offer from brief / targeting */
  offerLine?: string
  /** Booking / calendar URL — only for reply stage after interest, never cold open */
  bookingLink?: string
  /** Optional light asset offer (checklist, one-pager) — first / followup only */
  softAsset?: string
}

/** Shared instruction block for evaluate, draftOutreach, listener + inbox agents. */
export function outreachVoiceInstructions(channel: 'whatsapp' | 'telegram' = 'whatsapp'): string {
  const label = channel === 'telegram' ? 'Telegram' : 'WhatsApp'
  return [
    `${label} 1:1 voice (short, clean, human chat — never email prose):`,
    '- Length budget (hard): first DM ≤ ~450 characters total; value line ≤ ~120 characters. Follow-up ≤ ~280. Write so it already fits — never paste a long brief and cut it with “…” mid-word.',
    '- REWRITE the workspace offer into one natural chat sentence. Do NOT dump the full positioning one-liner, feature list, or website copy.',
    '- Structure every draft as: (1) personal hook from their role, company, or signal, (2) one clear value line, (3) one soft CTA.',
    '- Soft CTAs only — and VARY them. Do not reuse the same closer on every lead. Rotate naturally (curious question, offer to share how it works, invite a yes/no, light asset only when the brief has one).',
    '- Never default every draft to “Reply and I will send a short one-pager. No obligation.” That reads like spam.',
    '- Sound like a sharp peer on chat in the operator’s market (natural local phrasing from the brief / geography, not stiff corporate English). Prefer concrete ops language over buzzwords.',
    '- Never cite WhatsApp stubs like "<Media omitted>" — only real speech.',
    '- Too much copy kills replies. No walls of text, no "Dear…", no "Best regards", no pitch decks, no multi-paragraph essays.',
    '- Skip em dashes and double hyphens. Use commas or a new line. Never end a draft with ellipsis because you ran out of space.',
    '- Never pitch in the group. Never invent prices, customers, or calendar URLs.',
    '- First DM: cite a real detail (role, company, or their signal), one value line, soft ask. Do NOT include a calendar/booking link.',
    '- Follow-up (after quiet days): shorter bump that re-anchors the same pain; invite a yes or a clear no — still no calendar.',
    '- After clear interest (e.g. "interested", "share more", pricing questions, yes): answer briefly, offer ideas or details, THEN include booking link only if one exists in the brief.',
    '- Use workspace First DM / Do say / Never say / Booking fields when present. Personalize with grounded company/role/city — never invent facts.',
  ].join('\n')
}

export function composeHeuristicOutreachDraft(input: OutreachDraftInput): string {
  const first = firstName(input.memberName)
  const pain = clampPhrase(usableSignalText(input.pain, 'your note'), 90)
  // Distill brief copy into a chat-sized value line (human rewrite, not a hard chop).
  const offer = humanizeOfferLine(
    input.offerLine || 'we help teams cut the busywork around follow-ups and handoffs',
  )
  const soft = input.softAsset?.trim()
    ? clampPhrase(input.softAsset.trim(), 80)
    : undefined
  const stage = input.stage ?? 'first'
  const booking = input.bookingLink?.trim()
  const hook = personalHook(input)
  const seed = `${input.memberName}|${input.pain}|${input.signalQuote ?? ''}|${stage}`

  const draft =
    stage === 'followup'
      ? [
          `Hi ${first}, quick follow-up on my note about ${pain}.`,
          pickVariant(FOLLOWUP_CTAS, seed, soft),
        ].join('\n')
      : stage === 'reply'
        ? [
            `Hi ${first}, glad that landed.`,
            pickVariant(REPLY_CTAS, seed, soft),
            ...(booking ? [`If useful, grab a slot here: ${booking}`] : []),
          ].join('\n')
        : [
            `Hi ${first}, ${hook}.`,
            `${capitalize(offer)}.`,
            pickVariant(FIRST_CTAS, seed, soft),
          ].join('\n')

  return toChatPunctuation(draft)
}

type CtaTemplate = (soft?: string) => string

const FIRST_CTAS: CtaTemplate[] = [
  () => 'Curious if cleaner dispatch would help your ops?',
  () => 'Worth a quick reply if that pain still shows up?',
  () => 'Open to a short chat about how fleets handle this?',
  () => 'If useful I can show how it works in one reply.',
  (soft) =>
    soft
      ? `Happy to send ${soft} if you want a peek.`
      : 'Happy to share how it works if you want a peek.',
  (soft) =>
    soft
      ? `Reply and I will send ${soft}.`
      : 'Reply if you want the short version of how it works.',
]

const FOLLOWUP_CTAS: CtaTemplate[] = [
  () => 'Still on your plate, or should I close this out?',
  () => 'Worth a quick yes or no when you have a sec?',
  (soft) =>
    soft
      ? `I can still send ${soft} if helpful — or say pass.`
      : 'I can share a quick how-it-works if helpful — or say pass.',
  () => 'If that ops pain cooled off, all good — just say so.',
]

const REPLY_CTAS: CtaTemplate[] = [
  (soft) =>
    soft
      ? `Happy to share a few concrete ideas, or send ${soft} if you prefer async.`
      : 'Happy to share a few concrete ideas, or keep it async if you prefer.',
  () => 'Want the short version of how it works, or a couple of concrete ideas?',
  (soft) =>
    soft
      ? `I can walk through it briefly, or send ${soft}.`
      : 'I can walk through it briefly whenever works for you.',
]

function pickVariant(templates: CtaTemplate[], seed: string, soft?: string): string {
  const index = hashSeed(seed) % templates.length
  return templates[index]!(soft)
}

function hashSeed(seed: string): number {
  let hash = 0
  for (let i = 0; i < seed.length; i += 1) {
    hash = (hash * 31 + seed.charCodeAt(i)) >>> 0
  }
  return hash
}

function personalHook(input: OutreachDraftInput): string {
  const company = input.company?.trim()
  const role = input.role?.trim()
  const signal = usableSignalText(input.signalQuote, '')
  const pain = clampPhrase(usableSignalText(input.pain, 'your note'), 90)

  if (company && role) {
    return `you're ${role} at ${company}`
  }
  if (company) {
    return `you work at ${company}`
  }
  if (signal) {
    return `saw your note about ${clampPhrase(signal, 100)}`
  }
  return `saw your note about ${pain}`
}

export function firstName(fullName: string): string {
  const part = fullName.trim().split(/\s+/)[0] || 'there'
  if (part.length <= 1 || /^\+?\d+$/.test(part)) return 'there'
  return part
}

/** Chat-sized value line — humans don’t paste website blurbs into DMs. */
const OFFER_LINE_MAX = 120

/**
 * Turn a long brief/one-liner into one natural value sentence.
 * Prefer the clause before ":" / "—" / ";" when that already reads complete.
 */
export function humanizeOfferLine(value: string): string {
  const cleaned = value.replace(/\s+/g, ' ').trim()
  if (!cleaned) return cleaned
  if (cleaned.length <= OFFER_LINE_MAX) {
    return cleaned.replace(/[.!?]+$/, '')
  }

  const beforeBreak = cleaned.split(/\s*[:;—–]\s*/)[0]?.trim() ?? cleaned
  if (
    beforeBreak.length >= 36 &&
    beforeBreak.length <= OFFER_LINE_MAX &&
    /\b(is|helps?|lets?|for|with)\b/i.test(beforeBreak)
  ) {
    return beforeBreak.replace(/[.!?]+$/, '')
  }

  const firstSentence = cleaned.match(/^(.+?[.!?])(?:\s|$)/)?.[1]?.trim()
  if (firstSentence && firstSentence.length >= 36 && firstSentence.length <= OFFER_LINE_MAX) {
    return firstSentence.replace(/[.!?]+$/, '')
  }

  // Last resort: end on a whole word, no mid-word ellipsis.
  return clampPhrase(beforeBreak.length >= 36 ? beforeBreak : cleaned, OFFER_LINE_MAX)
}

function clampPhrase(value: string, max: number): string {
  const cleaned = value.replace(/\s+/g, ' ').trim()
  if (cleaned.length <= max) return cleaned
  const sliced = cleaned.slice(0, max).trim()
  const lastSpace = sliced.lastIndexOf(' ')
  const atWord = lastSpace > Math.floor(max * 0.55) ? sliced.slice(0, lastSpace).trim() : sliced
  const neat = atWord.replace(/[,:;.\-–—/]+$/u, '').trim()
  // Prefer a clean shorter phrase with no ellipsis when we can stop at a word.
  if (neat && neat.length >= Math.floor(max * 0.55)) return neat
  return neat ? `${neat}…` : `${sliced}…`
}

function capitalize(value: string): string {
  if (!value) return value
  return value.charAt(0).toUpperCase() + value.slice(1)
}

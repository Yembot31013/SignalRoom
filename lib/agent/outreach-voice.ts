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
    '- Length: first DM 2–4 short lines; follow-up 2–3; reply after interest can be slightly longer but still scannable.',
    '- Structure every draft as: (1) personal hook from their role, company, or signal, (2) one clear value line, (3) one soft CTA.',
    '- Soft CTAs only, e.g. "Reply and I will send…", "Worth a quick reply?", "Happy to share a short one-pager." Never hard-sell or urgency tricks.',
    '- Sound like a sharp peer on chat in the operator’s market (natural local phrasing from the brief / geography, not stiff corporate English). Prefer concrete ops language over buzzwords.',
    '- Never cite WhatsApp stubs like "<Media omitted>" — only real speech.',
    '- Too much copy kills replies. No walls of text, no "Dear…", no "Best regards", no pitch decks, no multi-paragraph essays.',
    '- Skip em dashes and double hyphens. Use commas or a new line.',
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
  // Prefer a full short sentence from the brief — never mid-word “tracki…”.
  const offer = clampOfferLine(
    input.offerLine || 'we help teams cut the busywork around follow-ups and handoffs',
  )
  const soft = clampPhrase(input.softAsset || 'a short one-pager', 80)
  const stage = input.stage ?? 'first'
  const booking = input.bookingLink?.trim()
  const hook = personalHook(input)

  const draft =
    stage === 'followup'
      ? [
          `Hi ${first}, quick follow-up on my note about ${pain}.`,
          `If that still shows up, I can share ${soft}. Worth a quick reply? If not, just say so.`,
        ].join('\n')
      : stage === 'reply'
        ? [
            `Hi ${first}, glad that landed.`,
            `Happy to share a few concrete ideas on ${pain}, or send ${soft} if you prefer async.`,
            ...(booking ? [`If useful, grab a slot here: ${booking}`] : []),
          ].join('\n')
        : [
            `Hi ${first}, ${hook}.`,
            `${capitalize(offer)}.`,
            `Reply and I will send ${soft}. No obligation.`,
          ].join('\n')

  return toChatPunctuation(draft)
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

/** Keep first DM value lines readable — word-safe, prefer first sentence. */
const OFFER_LINE_MAX = 220

function clampOfferLine(value: string): string {
  const cleaned = value.replace(/\s+/g, ' ').trim()
  if (!cleaned) return cleaned
  const firstSentence = cleaned.match(/^(.+?[.!?])(?:\s|$)/)?.[1]?.trim()
  if (firstSentence && firstSentence.length >= 40 && firstSentence.length <= OFFER_LINE_MAX) {
    return firstSentence.replace(/[.!?]+$/, '')
  }
  return clampPhrase(cleaned, OFFER_LINE_MAX)
}

function clampPhrase(value: string, max: number): string {
  const cleaned = value.replace(/\s+/g, ' ').trim()
  if (cleaned.length <= max) return cleaned
  const sliced = cleaned.slice(0, max).trim()
  const lastSpace = sliced.lastIndexOf(' ')
  const atWord = lastSpace > Math.floor(max * 0.6) ? sliced.slice(0, lastSpace).trim() : sliced
  // Drop dangling partial words / punctuation before any ellipsis.
  const neat = atWord.replace(/[,:;.\-–—/]+$/u, '').trim()
  return neat ? `${neat}…` : `${sliced}…`
}

function capitalize(value: string): string {
  if (!value) return value
  return value.charAt(0).toUpperCase() + value.slice(1)
}

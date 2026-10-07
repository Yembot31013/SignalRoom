/**
 * Channel-native 1:1 voice for WhatsApp / Telegram.
 * Pattern inspired by strong email sequences (hook → light value → soft CTA),
 * but shorter and more conversational for chat.
 */

export type OutreachStage = 'first' | 'followup' | 'reply'

export type OutreachDraftInput = {
  memberName: string
  pain: string
  signalQuote?: string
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
    `${label} 1:1 voice (critical — not email):`,
    '- Sound like a sharp human on chat: short, warm, specific. Not a formal letter.',
    '- Structure that works: (1) connect to THEIR concrete signal, (2) one plain value line, (3) one soft CTA (question or light offer).',
    '- Too much copy kills replies. Prefer 2–5 short lines. No walls of text, no “Dear…”, no “Best regards”.',
    '- Skip em dashes and double hyphens. Use commas or a new line.',
    '- Never pitch in the group. Never hard-sell (“buy now”, “guaranteed”, “limited time”).',
    '- First DM: cite a real detail from their message/ops, one clarifying question OR a low-friction offer (e.g. short checklist). Do NOT drop the calendar link yet.',
    '- Follow-up (after several quiet days): shorter bump that re-anchors the pain — still no calendar spam.',
    '- After they show interest (“I’ll check it out”, questions, yes): THEN share plans/pricing briefly and the booking link if one exists in the brief.',
    '- Use the workspace First DM / Do say / Never say / Booking fields when present. Never invent a calendar URL.',
    '- Personalize with company, role, city, or ops detail when grounded — never invent facts.',
  ].join('\n')
}

export function composeHeuristicOutreachDraft(input: OutreachDraftInput): string {
  const first = firstName(input.memberName)
  const pain = clampPhrase(input.pain, 90)
  const signal = clampPhrase(input.signalQuote || input.pain, 100)
  const offer =
    clampPhrase(input.offerLine || 'we help teams keep dispatch and proof in one place', 120)
  const soft =
    clampPhrase(input.softAsset || 'a short one-page checklist', 80)
  const stage = input.stage ?? 'first'
  const booking = input.bookingLink?.trim()

  if (stage === 'followup') {
    return [
      `Hi ${first}, quick follow-up on my note about ${pain}.`,
      `Still curious how you handle that day to day — if useful I can send ${soft}.`,
    ].join('\n')
  }

  if (stage === 'reply') {
    const lines = [
      `Hi ${first}, glad that landed.`,
      `If it helps, happy to walk through how ${offer} for teams like yours.`,
    ]
    if (booking) {
      lines.push(`Easiest is grab any time that works: ${booking}`)
    } else {
      lines.push(`What does follow-up on that look like for you now?`)
    }
    return lines.join('\n')
  }

  return [
    `Hi ${first}, saw your note about ${signal}.`,
    `${capitalize(offer)}.`,
    `What does that look like for you now? If useful I can send ${soft}.`,
  ].join('\n')
}

export function firstName(fullName: string): string {
  const part = fullName.trim().split(/\s+/)[0] || 'there'
  if (part.length <= 1 || /^\+?\d+$/.test(part)) return 'there'
  return part
}

function clampPhrase(value: string, max: number): string {
  const cleaned = value.replace(/\s+/g, ' ').trim()
  if (cleaned.length <= max) return cleaned
  return `${cleaned.slice(0, max).trim()}…`
}

function capitalize(value: string): string {
  if (!value) return value
  return value.charAt(0).toUpperCase() + value.slice(1)
}

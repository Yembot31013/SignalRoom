/**
 * Shared outreach voice for WhatsApp / Telegram 1:1 drafts.
 * Pattern: short human chat — light value, soft ask. Role-specific rules stay out of
 * the general prompt and are injected only when Mind knows the role (e.g. fleet).
 */

import { salesOsInstructions } from '@/lib/agent/sales-os'
import { toChatPunctuation, usableSignalText } from '@/lib/agent/usable-signal-text'
import type { ProjectDocs } from '@/lib/schemas'

export type OutreachStage = 'first' | 'followup' | 'reply'

export type OutreachDraftInput = {
  memberName: string
  pain: string
  signalQuote?: string
  company?: string
  role?: string
  /** Mind role label when known (fleet | shipper | …). */
  signalRole?: string
  stage?: OutreachStage
  /** One-line offer from brief / targeting */
  offerLine?: string
  /** Booking / calendar URL — only when includeBooking is true */
  bookingLink?: string
  /**
   * Append booking on reply stage. Default false — pitch video / soft asset first;
   * calendar only after a clear call/meeting ask.
   */
  includeBooking?: boolean
  /** Optional light asset offer (checklist, one-pager, pitch video) */
  softAsset?: string
}

/**
 * Shared channel voice — role-agnostic. Pass `signalRole` only when drafting for a
 * classified Mind lead so fleet rules don’t bleed into every prompt.
 */
export function outreachVoiceInstructions(
  channel: 'whatsapp' | 'telegram' = 'whatsapp',
  options?: {
    signalRole?: string
    docs?: ProjectDocs | null
    stage?: OutreachStage
    /** Pitch file is already on the thread. Next step is an answer plus a session link. */
    videoDelivered?: boolean
  },
): string {
  const label = channel === 'telegram' ? 'Telegram' : 'WhatsApp'
  const signalRole = normalizeRoleLabel(options?.signalRole)
  const requester = signalRole === 'requester'
  const videoDelivered = Boolean(options?.videoDelivered) && !requester
  const base = [
    `${label} 1:1 voice (short, clean, human chat — never email prose):`,
    '- Length budget (hard): first DM ≤ ~420 characters total; value line ≤ ~100 characters. Follow-up ≤ ~260. Write so it already fits — never paste a long brief and cut it with “…” mid-word.',
    '- REWRITE the workspace offer into one natural chat sentence. Do NOT dump the full positioning one-liner, feature list, or website copy.',
    '- Structure: (1) human open, (2) one light value line, (3) one soft CTA that invites a reply before the pitch deepens.',
    '- Soft CTAs only — and VARY them. Never stamp every draft with the same closer.',
    '- Never default every draft to “Reply and I will send a short one-pager. No obligation.” That reads like spam.',
    '- You speak as a person on the team. Never say you are an AI, a bot, a chatbot, or automated. If they ask who this is, say you are a representative of the company. Do not explain how the message was written.',
    '- Be direct. If the next step is clear, do that step in this message. Do not ask "would that be helpful", "would you like me to send it", or "want me to send it".',
    '- If the chat is circling (same greeting or same offer, no new fact), close in one line and stop. Do not take another lap, and do not tell them you think they are automated.',
    '- Sound like a sharp peer on chat in the operator’s market (natural local phrasing from the brief / geography, not stiff corporate English). Prefer concrete language from THIS brief over buzzwords.',
    '- Never cite WhatsApp stubs like "<Media omitted>" — only real speech. Skip useless signals like “check dm”, “dm”, “hi”.',
    '- Too much copy kills replies. No walls of text, no "Dear…", no "Best regards", no pitch decks, no multi-paragraph essays.',
    '- Skip em dashes and double hyphens. Use commas or a new line. Never end a draft with ellipsis because you ran out of space.',
    '- Never pitch in the group. Never invent prices, customers, or calendar URLs.',
    requester
      ? '- First DM: ask if they got a rider yet. If yes, ask for the number. No product pitch and no video.'
      : '- First DM: light value + soft ask. No calendar/booking link. Hold one-pagers / deep pitch / video until they reply when the ask is just a confirm.',
    requester
      ? '- Follow-up (after quiet days): ask if they got a rider yet. If yes, ask for that number. No video, no calendar.'
      : '- Follow-up (after quiet days): shorter bump; invite a yes or a clear no — still no calendar. If an outreach video is in the brief, offer that short clip as a soft nudge (more reason not to ignore) — do not paste a long transcript.',
    requester
      ? '- After they engage: if a rider helped, take the number. Do not offer a video or calendar.'
      : videoDelivered
        ? '- The pitch video is already on the thread. Do not send another video. Answer their latest message in one or two lines, then invite them to book a session and include the booking link so they can get questions answered.'
        : '- After they engage: answer briefly. Prefer a short pitch/explainer video (when in the brief) before any calendar link — earn the next step, do not assume they want a meeting.',
    requester
      ? '- Do not send a video file or a booking link on this thread.'
      : videoDelivered
        ? '- Do not start this message with `[Video]` and do not attach another file.'
        : '- When delivering that video file now (not just offering), start the draft with `[Video]` then a short caption (always include a caption so WhatsApp and the inbox must match). Never paste the raw video URL — the pipeline attaches the file.',
    requester
      ? '- If they share a rider number, thank them and stop. Never invent a number.'
      : videoDelivered
        ? '- Include the booking link once. Booking a session is the next step after the video, including when they ask how it works.'
        : '- Booking/calendar link ONLY when they clearly ask for a call, demo, meeting, or say yes to booking. Soft clarifications (“ok”, “tell me more”, “we also handle X”) are NOT booking cues — offer the video / one concrete idea instead.',
    '- Never dump a feature list + calendar in one breath. Sound like a sharp peer converting interest, not a bot racing to book.',
    '- Use workspace First DM / Do say / Never say / Booking fields when present. Personalize with grounded company/role/city — never invent facts.',
  ].join('\n')
  const salesOs = salesOsInstructions({
    docs: options?.docs,
    stage: options?.stage,
    channel,
    signalRole: normalizeRoleLabel(options?.signalRole),
    ...(videoDelivered ? { videoDelivered: true } : {}),
  })
  const roleHints = outreachRoleVoiceHints(options?.signalRole)
  return [base, salesOs, roleHints].filter(Boolean).join('\n')
}

/** Role-only addendum — empty for unknown roles so the general prompt stays clean. */
export function outreachRoleVoiceHints(signalRole?: string | null): string {
  const role = normalizeRoleLabel(signalRole)
  if (role === 'provider') {
    return [
      'Role addendum (fleet / logistics capacity — only for this lead):',
      '- Do NOT quote or paraphrase their group message (“saw your note about…”, “you posted…”). They already know what they posted.',
      '- Do NOT tell them they are a logistics/fleet company — that is obvious.',
      '- Open by confirming they still run fleet/courier ops (or that they are the right person on dispatch), one light value line, soft yes/no. Deep pitch / one-pager only after they reply.',
    ].join('\n')
  }
  if (role === 'requester') {
    return [
      'Role addendum (shipper — only for this lead; overrides any clip / one-pager / pitch offer):',
      '- Goal is the contact of whoever moved the package, not a product pitch.',
      '- Ask if they got a rider yet. If yes, ask for that person\'s number. If not, one soft "still looking?" then stop.',
      '- You may lightly ground on a real route/load detail if it is concrete — never invent one.',
      '- Never offer a pitch video, clip, one-pager, feature list, or calendar. Never pitch fleet software.',
    ].join('\n')
  }
  return ''
}

export function composeHeuristicOutreachDraft(input: OutreachDraftInput): string {
  const first = firstName(input.memberName)
  const pain = clampPhrase(usableSignalText(input.pain, 'ops'), 90)
  const rawOffer = input.offerLine?.trim()
  const offer = humanizeOfferLine(
    rawOffer || 'happy to share a short idea if useful on your side',
  )
  const soft = input.softAsset?.trim()
    ? clampPhrase(input.softAsset.trim(), 80)
    : undefined
  const stage = input.stage ?? 'first'
  const booking = input.bookingLink?.trim()
  const includeBooking = Boolean(input.includeBooking && booking)
  const hook = personalHook(input)
  const seed = `${input.memberName}|${input.pain}|${input.signalQuote ?? ''}|${input.signalRole ?? ''}|${stage}`
  const fleetish = isFleetish(input)

  if (isShipper(input)) {
    return toChatPunctuation(composeShipperDraft(input, first, seed))
  }

  const draft =
    stage === 'followup'
      ? [
          `Hi ${first}, quick bump on my earlier note.`,
          // When a video/soft asset exists, always offer it — quiet bumps need a reason not to ignore.
          pickVariant(soft ? FOLLOWUP_SOFT_CTAS : FOLLOWUP_CTAS, seed, soft),
        ].join('\n')
      : stage === 'reply'
        ? [
            `Hi ${first}, glad that landed.`,
            pickVariant(soft ? REPLY_SOFT_CTAS : REPLY_CTAS, seed, soft),
            ...(includeBooking
              ? [`If you want to talk it through with the team, grab a slot here: ${booking}`]
              : []),
          ].join('\n')
        : [
            `Hi ${first}, ${hook}.`,
            `${capitalize(offer)}.`,
            pickVariant(fleetish ? FLEET_FIRST_CTAS : FIRST_CTAS, seed, soft),
          ].join('\n')

  return toChatPunctuation(draft)
}

type CtaTemplate = (soft?: string) => string

const FIRST_CTAS: CtaTemplate[] = [
  () => 'Curious if that still shows up on your side?',
  () => 'Worth a quick reply if that pain is real?',
  () => 'If useful I can share how it works in one reply.',
  () => 'Open to a short chat about how teams handle this?',
  (soft) =>
    soft
      ? `Happy to send ${soft} after you reply — only if useful.`
      : 'Happy to share how it works after you reply.',
]

/** Confirm-first CTAs for fleet/logistics — hold the asset until they engage. */
const FLEET_FIRST_CTAS: CtaTemplate[] = [
  () => 'You still running fleet / courier ops day to day?',
  () => 'Are you the right person on dispatch / riders?',
  () => 'If yes, I can share how we keep requests and riders cleaner — no long pitch.',
  () => 'Just confirming before I share anything longer.',
  () => 'Reply yes/no and I will keep it short either way.',
]

const FOLLOWUP_CTAS: CtaTemplate[] = [
  () => 'Still on your plate, or should I close this out?',
  () => 'Worth a quick yes or no when you have a sec?',
  () => 'If that ops pain cooled off, all good — just say so.',
  () => 'I can share a quick how-it-works if helpful — or say pass.',
  () => 'Quiet on my side — want a quick how-it-works, or should I close this?',
  () => 'One more soft nudge if useful — or say pass and I will close it.',
]

/** Used when docs have a pitch/outreach video (or other soft asset) ready. */
const FOLLOWUP_SOFT_CTAS: CtaTemplate[] = [
  (soft) => `I can still send ${soft ?? 'a short clip'} if helpful — or say pass.`,
  (soft) =>
    `Quiet on my side — want ${soft ?? 'a short clip'} so it’s clearer why this matters, or should I close this?`,
  (soft) =>
    `One more soft nudge: I can drop ${soft ?? 'a short clip'} so you see the value fast — or say pass.`,
  (soft) =>
    `If useful I can send ${soft ?? 'a short clip'} — quick yes/no and I’ll keep it light.`,
]

const REPLY_CTAS: CtaTemplate[] = [
  () => 'Happy to share a few concrete ideas, or keep it async if you prefer.',
  () => 'Want the short version of how it works, or a couple of concrete ideas?',
  () => 'I can walk through it briefly whenever works for you.',
]

/** Reply CTAs when a pitch video / soft asset is ready — video before calendar. */
const REPLY_SOFT_CTAS: CtaTemplate[] = [
  (soft) =>
    `I can send ${soft ?? 'a short clip'} so you see the value fast — then we can talk if it clicks.`,
  (soft) =>
    `Want ${soft ?? 'a short walkthrough clip'} first? If it resonates we can set a quick chat with the team.`,
  (soft) =>
    `Happy to drop ${soft ?? 'a short pitch video'} — no pressure. Meeting link only if you want to go deeper.`,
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

const WEAK_SIGNAL =
  /^(check\s*dm|dm|hi+|hello|good\s*morning|good\s*evening|available|pls|please|ok|okay)\.?$/i

function isWeakSignal(signal: string): boolean {
  const cleaned = signal.replace(/\s+/g, ' ').trim()
  if (cleaned.length < 12) return true
  if (WEAK_SIGNAL.test(cleaned)) return true
  if (/^check\s*dm\b/i.test(cleaned) && cleaned.length < 40) return true
  return false
}

function isShipper(input: OutreachDraftInput): boolean {
  return normalizeRoleLabel(input.signalRole) === 'requester'
}

function composeShipperDraft(input: OutreachDraftInput, first: string, seed: string): string {
  const stage = input.stage ?? 'first'
  if (stage === 'followup') {
    return [`Hi ${first}, quick check.`, pickVariant(SHIPPER_FOLLOWUP_CTAS, seed)].join('\n')
  }
  if (stage === 'reply') {
    return [`Hi ${first}, thanks.`, pickVariant(SHIPPER_REPLY_CTAS, seed)].join('\n')
  }
  return [`Hi ${first}, ${shipperHook(input)}.`, pickVariant(SHIPPER_FIRST_CTAS, seed)].join('\n')
}

function shipperHook(input: OutreachDraftInput): string {
  const signal = usableSignalText(input.signalQuote || input.pain, '')
  if (signal && !isWeakSignal(signal)) {
    return `caught your note on ${clampPhrase(signal, 70)}`
  }
  return 'quick one on that delivery'
}

const SHIPPER_FIRST_CTAS: CtaTemplate[] = [
  () => 'Did you get a rider yet? If yes, their number is enough.',
  () => 'Still looking, or did someone already take it? If they did, drop their contact.',
  () => 'If a rider already helped, mind sharing their number?',
]

const SHIPPER_FOLLOWUP_CTAS: CtaTemplate[] = [
  () => 'Did you get a rider yet? If yes, their number is enough.',
  () => 'Still looking, or did someone already take it? If they did, drop their contact.',
  () => 'If that move is covered, their WhatsApp number helps. If not, say so and I will close this.',
  () => 'If a rider already helped, mind sharing their number? If not, all good.',
]

const SHIPPER_REPLY_CTAS: CtaTemplate[] = [
  () => 'If someone already took it, drop their number here.',
  () => 'If you are still looking, say so. If a rider helped, their contact is enough.',
]

function isFleetish(input: OutreachDraftInput): boolean {
  if (isShipper(input)) return false
  const blob = [
    input.signalRole,
    input.role,
    input.company,
    input.pain,
    input.signalQuote,
    input.memberName,
  ]
    .filter(Boolean)
    .join(' ')
    .toLowerCase()
  return /\b(provider|fleet|courier|logistics|rider|dispatch|delivery|transport|truck|haulage)\b/.test(
    blob,
  )
}

function normalizeRoleLabel(role?: string | null): string {
  const value = (role ?? '').trim().toLowerCase()
  if (value === 'shipper') return 'requester'
  if (value === 'fleet') return 'provider'
  return value
}

function personalHook(input: OutreachDraftInput): string {
  const company = input.company?.trim()
  const role = input.role?.trim()
  const signal = usableSignalText(input.signalQuote, '')
  const fleetish = isFleetish(input)

  // Fleet: never cite their group post — confirm ops instead.
  if (fleetish) {
    if (company && !/telegram|whatsapp|group/i.test(company)) {
      return `quick one — is ${company} still moving loads / riders day to day`
    }
    return 'quick one — you still running fleet or courier ops day to day'
  }

  if (company && role) {
    return `you're ${role} at ${company}`
  }
  if (company) {
    return `you work at ${company}`
  }
  // Non-fleet only: cite a real group signal when it is concrete (not “check dm”).
  if (signal && !isWeakSignal(signal)) {
    return `caught your note on ${clampPhrase(signal, 80)}`
  }
  return 'quick one for you'
}

export function firstName(fullName: string): string {
  const part = fullName.trim().split(/\s+/)[0] || 'there'
  if (part.length <= 1 || /^\+?\d+$/.test(part)) return 'there'
  // "Teemah Accessories..." — keep first token if it looks like a name/brand
  if (part.length > 18) return 'there'
  return part
}

/** Chat-sized value line — humans don’t paste website blurbs into DMs. */
const OFFER_LINE_MAX = 100

/**
 * Turn a long brief/one-liner into one natural value sentence.
 * Prefer the clause before ":" / "—" / ";" when that already reads complete.
 */
export function humanizeOfferLine(value: string): string {
  const cleaned = value.replace(/\s+/g, ' ').trim()
  if (!cleaned) return cleaned

  // "X is … software for Y: features..." → peer-sounding rewrite (no niche invent)
  const softwareFor = cleaned.match(
    /^(.+?)\s+is\s+(.+?)\s+software\s+for\s+(.+?)(?:[:.—–]|$)/i,
  )
  if (softwareFor) {
    const product = softwareFor[1]!.trim()
    const kind = softwareFor[2]!.trim()
    const who = softwareFor[3]!.trim().replace(/\s+in\s+.+$/i, '').trim()
    const rewritten = `we help ${who} with ${kind}`
    if (rewritten.length <= OFFER_LINE_MAX) return rewritten
    return clampPhrase(`${product} helps with ${kind}`, OFFER_LINE_MAX)
  }

  if (cleaned.length <= OFFER_LINE_MAX) {
    return cleaned.replace(/[.!?]+$/, '')
  }

  const beforeBreak = cleaned.split(/\s*[:;—–]\s*/)[0]?.trim() ?? cleaned
  if (
    beforeBreak.length >= 28 &&
    beforeBreak.length <= OFFER_LINE_MAX &&
    /\b(is|helps?|lets?|for|with)\b/i.test(beforeBreak)
  ) {
    return beforeBreak.replace(/[.!?]+$/, '')
  }

  const firstSentence = cleaned.match(/^(.+?[.!?])(?:\s|$)/)?.[1]?.trim()
  if (firstSentence && firstSentence.length >= 28 && firstSentence.length <= OFFER_LINE_MAX) {
    return firstSentence.replace(/[.!?]+$/, '')
  }

  return clampPhrase(beforeBreak.length >= 28 ? beforeBreak : cleaned, OFFER_LINE_MAX)
}

function clampPhrase(value: string, max: number): string {
  const cleaned = value.replace(/\s+/g, ' ').trim()
  if (cleaned.length <= max) return cleaned
  const sliced = cleaned.slice(0, max).trim()
  const lastSpace = sliced.lastIndexOf(' ')
  const atWord = lastSpace > Math.floor(max * 0.55) ? sliced.slice(0, lastSpace).trim() : sliced
  const neat = atWord.replace(/[,:;.\-–—/]+$/u, '').trim()
  if (neat && neat.length >= Math.floor(max * 0.55)) return neat
  return neat ? `${neat}…` : `${sliced}…`
}

function capitalize(value: string): string {
  if (!value) return value
  return value.charAt(0).toUpperCase() + value.slice(1)
}

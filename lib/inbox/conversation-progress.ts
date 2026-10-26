import { firstName } from '@/lib/agent/outreach-voice'
import type { ThreadMessage } from '@/lib/schemas'

/**
 * What the latest turn is doing.
 * `identity` — they asked who is writing.
 * `stalled` — the chat is repeating with no new fact (a person does not do that).
 * `open` — there is still something to answer or send.
 */
export type ConversationRead = { kind: 'identity' } | { kind: 'stalled' } | { kind: 'open' }

const IDENTITY =
  /\b(who(?:'s| is) this(?!\s+(?:rider|courier|driver|person|guy|number|one))|who are you|who am i (?:talking|speaking|chatting) (?:to|with)|who(?:'s| is) messaging|are you (?:a |an |the )?(?:bot|ai|a\.i\.|robot|human|real(?: person)?|automated|rider|courier|driver|dispatcher)|is this (?:a |an )?(?:bot|ai|automated|real person)|what company is this|which company)\b/i

const PROGRESS =
  /\b(send it|send the|send me|yes|yeah|yep|interested|how much|price|pricing|cost|call me|meeting|demo|not interested|stop|wrong number|my number)\b|\d{7,}/i

const THIN =
  /^(?:hi|hello|hey|ok|okay|thanks|thank you|good morning|good afternoon|good evening|how can i help(?: you)?|how may i (?:assist|help)(?: you)?|please clarify|what do you mean|sure|alright)[.!?\s]*$/i

const BOT_COPY =
  /\b(thank you for contacting|thanks for contacting|how can we assist|how may we assist|virtual assistant|automated (?:message|reply)|i am an? (?:ai|bot)|i'm an? (?:ai|bot)|this is an? (?:ai|bot|automated)|please leave (?:your |a )?message|our (?:agents|team) will (?:get back|respond))\b/i

const PERMISSION_ASK =
  /\b(would that be helpful|would you like me to|want me to send|shall i send|should i send|do you want me to)\b/i

const AUTOMATION_DISCLOSURE =
  /\b(?:i am|i'm|this is) an? (?:ai|a\.i\.|bot|chatbot|virtual assistant|automated (?:assistant|message|system))\b/i

export function readConversation(messages: ThreadMessage[]): ConversationRead {
  const active = messages.filter(
    (row) =>
      !row.deletedAt &&
      row.sender !== 'system' &&
      row.sender !== 'note' &&
      row.text.trim().length > 0,
  )
  const inbound = active.filter((row) => row.sender === 'lead')
  const latest = inbound.at(-1)?.text ?? ''
  if (!latest) return { kind: 'open' }

  if (isIdentityAsk(latest)) {
    return alreadyIntroduced(active) ? { kind: 'stalled' } : { kind: 'identity' }
  }
  if (isBotCopy(latest)) return { kind: 'stalled' }
  if (isCircling(active, inbound)) return { kind: 'stalled' }
  return { kind: 'open' }
}

export function isIdentityAsk(text: string): boolean {
  return IDENTITY.test(text)
}

export function isBotCopy(text: string): boolean {
  return BOT_COPY.test(text)
}

export function isPermissionAsk(text: string): boolean {
  return PERMISSION_ASK.test(text)
}

export function disclosesAutomation(text: string): boolean {
  return AUTOMATION_DISCLOSURE.test(text)
}

/** Who is writing: a representative. Never an AI, bot, or assistant. */
export function representativeReply(latest: string, contactName: string, orgName: string): string {
  const who = firstName(contactName)
  const hi = who === 'there' ? 'Hi,' : `Hi ${who},`
  const org = orgName.trim() || 'the team'
  if (/\bare you (?:a |the )?(?:rider|courier|driver|dispatcher)\b/i.test(latest)) {
    return `${hi} no. This is a representative from ${org}.`
  }
  return `${hi} this is a representative from ${org}.`
}

/** One close. Another question would be the same lap. */
export function stallCloseDraft(contactName: string): string {
  const who = firstName(contactName)
  if (who === 'there') return "I'll leave this here. Reply if it's useful."
  return `${who}, I'll leave this here. Reply if it's useful.`
}

function alreadyIntroduced(messages: ThreadMessage[]): boolean {
  return messages.some(
    (row) =>
      (row.sender === 'agent' || row.sender === 'me') &&
      /\brepresentative from\b/i.test(row.text),
  )
}

function isCircling(active: ThreadMessage[], inbound: ThreadMessage[]): boolean {
  if (inbound.length < 2) return false
  const outbound = active.filter((row) => row.sender === 'agent' || row.sender === 'me')
  if (outbound.length < 2) return false
  const current = inbound[inbound.length - 1]!.text
  const previous = inbound[inbound.length - 2]!.text
  if (hasProgress(current)) return false
  const repeatedGreeting = isThin(current) && isThin(previous)
  const sameInbound = tokenJaccard(current, previous) >= 0.6
  const lastTwo = outbound.slice(-2)
  const sameOffer =
    tokenJaccard(lastTwo[0]!.text, lastTwo[1]!.text) >= 0.45 ||
    (isPermissionAsk(lastTwo[0]!.text) && isPermissionAsk(lastTwo[1]!.text))
  return (repeatedGreeting || sameInbound) && sameOffer
}

function isThin(text: string): boolean {
  const cleaned = text.replace(/\s+/g, ' ').trim()
  if (!cleaned || hasProgress(cleaned)) return false
  return THIN.test(cleaned)
}

function hasProgress(text: string): boolean {
  return PROGRESS.test(text)
}

function tokenJaccard(left: string, right: string): number {
  const a = tokens(left)
  const b = tokens(right)
  if (a.size === 0 || b.size === 0) return 0
  let shared = 0
  for (const token of a) {
    if (b.has(token)) shared += 1
  }
  const union = a.size + b.size - shared
  return union === 0 ? 0 : shared / union
}

const STOP = new Set([
  'the',
  'a',
  'an',
  'to',
  'of',
  'and',
  'or',
  'you',
  'your',
  'our',
  'this',
  'that',
  'for',
  'with',
])

function tokens(text: string): Set<string> {
  return new Set(
    text
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, ' ')
      .split(/\s+/)
      .filter((word) => word.length > 2 && !STOP.has(word)),
  )
}

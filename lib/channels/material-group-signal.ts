import { classifySignalRole } from '@/lib/agent/signal-role'

export type MaterialSignalAction = 'ignore' | 'keep' | 'reconsider'

export type MaterialSignalDecision = {
  action: MaterialSignalAction
  reason: string
}

const ACK_ONLY =
  /^(ok(ay)?|yes|no|nah|yep|yeah|hi+|hello|hey|thanks?|thank you|ty|pls|please|sir|ma|boss|abeg|hmm+|lol+|lmao|dm|check dm|come dm|from where\??|where\??|location\??|price\??|how much\??|same|noted|seen|👍|🙏|🔥)+[.!?]*$/i

const STRONG_SIGNAL =
  /\b(dm\s+(?:with\s+)?(?:best\s+)?price|any rider|who can|vacancies?|hiring|we are available|send us to|join our team|fleet|riders?\b|drivers?\b|dispatch|interstate|express delivery|pickup today|deliver tomorrow)\b/i

const ROUTE_HINT =
  /\b[\w./'-]{2,40}\s+to\s+[\w./':-]{2,40}\b/i

/**
 * Decide whether a new group post should force a Mind/inbox rewrite,
 * be filed quietly for later, or ignored as chatter.
 *
 * Human SDR posture: only change your mind when the new post actually moves
 * the story — otherwise keep useful crumbs without churning drafts.
 */
export function decideMaterialGroupSignal(input: {
  latestText: string
  priorSnippet?: string | null
  priorEvidence?: string | null
  priorSignalQuote?: string | null
  hasPriorJudgment: boolean
  memberName?: string
}): MaterialSignalDecision {
  const latest = normalize(input.latestText)
  if (!latest) {
    return { action: 'ignore', reason: 'empty' }
  }

  if (isNoise(latest)) {
    return { action: 'ignore', reason: 'chatter' }
  }

  const strong =
    STRONG_SIGNAL.test(latest) ||
    ROUTE_HINT.test(latest) ||
    latest.length >= 48

  const role = classifySignalRole([latest], { name: input.memberName })
  const roleful = role === 'fleet' || role === 'shipper'

  // First real judgment — always reconsider so Mind gets an initial take.
  if (!input.hasPriorJudgment) {
    return {
      action: strong || roleful || latest.length >= 24 ? 'reconsider' : 'keep',
      reason: 'first_judgment',
    }
  }

  const prior = normalize(
    input.priorSignalQuote || input.priorEvidence || input.priorSnippet || '',
  )
  if (prior && nearlySame(latest, prior)) {
    return { action: 'ignore', reason: 'duplicate_signal' }
  }

  // Strong / role-clear posts can flip or sharpen the card.
  if (strong || roleful) {
    if (prior && sharesSameStory(latest, prior) && !addsNewAngle(latest, prior)) {
      return { action: 'keep', reason: 'same_story_new_crumb' }
    }
    return { action: 'reconsider', reason: roleful ? `role_${role}` : 'strong_signal' }
  }

  // Mild but useful — park for later without rewriting the whole Mind/inbox take.
  if (latest.length >= 20 || /\b(lagos|abuja|ikeja|ajah|lekki|ikorodu|island|mainland)\b/i.test(latest)) {
    return { action: 'keep', reason: 'useful_later' }
  }

  return { action: 'ignore', reason: 'low_signal' }
}

function normalize(value: string): string {
  return value
    .toLowerCase()
    .replace(/\*+/g, '')
    .replace(/\s+/g, ' ')
    .replace(/[“”"']/g, '')
    .trim()
}

function isNoise(latest: string): boolean {
  if (latest.length <= 2) return true
  if (ACK_ONLY.test(latest)) return true
  // Emoji / punctuation only
  if (!/[a-z0-9]/i.test(latest)) return true
  return false
}

function nearlySame(a: string, b: string): boolean {
  if (a === b) return true
  if (a.includes(b) || b.includes(a)) {
    const shorter = Math.min(a.length, b.length)
    const longer = Math.max(a.length, b.length)
    return shorter >= 16 && shorter / longer >= 0.82
  }
  return false
}

function sharesSameStory(latest: string, prior: string): boolean {
  const latestTokens = meaningfulTokens(latest)
  const priorTokens = new Set(meaningfulTokens(prior))
  if (latestTokens.length === 0) return false
  const overlap = latestTokens.filter((t) => priorTokens.has(t)).length
  return overlap / latestTokens.length >= 0.55
}

function addsNewAngle(latest: string, prior: string): boolean {
  // New destinations, hiring, or capacity language that prior lacked.
  if (STRONG_SIGNAL.test(latest) && !STRONG_SIGNAL.test(prior)) return true
  const latestPlaces = latest.match(
    /\b(ikorodu|vgc|lekki|ajah|ikeja|mile\s*2|island|mainland|abuja|ph|port harcourt|ibadan|akure)\b/gi,
  )
  if (!latestPlaces?.length) return false
  return latestPlaces.some((place) => !prior.includes(place.toLowerCase()))
}

function meaningfulTokens(text: string): string[] {
  return text
    .split(/[^a-z0-9]+/i)
    .map((t) => t.toLowerCase())
    .filter((t) => t.length >= 3 && !STOP.has(t))
}

const STOP = new Set([
  'the',
  'and',
  'for',
  'with',
  'you',
  'your',
  'from',
  'this',
  'that',
  'are',
  'can',
  'who',
  'best',
  'only',
  'if',
  'our',
  'all',
  'any',
  'please',
  'dm',
  'price',
])

/**
 * Explee-style in-room search wave: a few keyword angles over the durable archive,
 * deduped speakers, bounded hits — like a hired researcher, not a full-history dump.
 */

export type SearchAngle = {
  label: string
  query: string
}

export type WaveHit = {
  handle: string
  name: string
  text: string
  time: string
  angle: string
  source: 'archive' | 'roster' | 'live'
  memberId?: string
}

export type WaveSpeaker = {
  handle: string
  name: string
  memberId?: string
  hitCount: number
  angles: string[]
  sampleQuotes: string[]
}

const STOP = new Set([
  'the',
  'and',
  'for',
  'with',
  'that',
  'this',
  'from',
  'into',
  'your',
  'our',
  'are',
  'was',
  'were',
  'have',
  'has',
  'will',
  'can',
  'need',
  'looking',
  'find',
  'people',
  'who',
  'want',
  'about',
  'group',
  'chat',
  'members',
])

/** Derive 2–3 short keyword angles from listener purpose + targeting ICP (no LLM). */
export function planSearchAngles(input: {
  purpose?: string
  customerProblem?: string
  offer?: string
  /** Targeting painTriggers.selected — highest priority angles. */
  painTriggers?: string[]
  positiveCriteria?: string[]
  decisionMakers?: string[]
  extraQueries?: string[]
  maxAngles?: number
}): SearchAngle[] {
  const max = Math.max(1, Math.min(input.maxAngles ?? 3, 5))
  const angles: SearchAngle[] = []
  const seen = new Set<string>()

  const push = (label: string, query: string) => {
    const q = query.trim().toLowerCase().replace(/\s+/g, ' ')
    if (q.length < 2 || seen.has(q)) return
    // Prefer a tight search term (first 3 meaningful words) for archive substring match.
    const clipped = q.split(/\s+/).slice(0, 3).join(' ')
    if (clipped.length < 2 || seen.has(clipped)) return
    seen.add(q)
    seen.add(clipped)
    angles.push({ label, query: clipped })
  }

  for (const extra of input.extraQueries ?? []) {
    push('custom', extra)
  }

  // Listener/targeting specificity first (what this room hire is for).
  for (const pain of input.painTriggers ?? []) {
    push('pain', pain)
    if (angles.length >= max) return angles.slice(0, max)
  }
  for (const criterion of input.positiveCriteria ?? []) {
    push('criteria', criterion)
    if (angles.length >= max) return angles.slice(0, max)
  }

  const blob = [
    input.purpose,
    input.customerProblem,
    input.offer,
    ...(input.decisionMakers ?? []),
  ]
    .filter(Boolean)
    .join(' ')
    .trim()

  const phrases = extractPhrases(blob)
  for (const phrase of phrases) {
    push('phrase', phrase)
    if (angles.length >= max) break
  }

  const tokens = blob
    .toLowerCase()
    .replace(/[^a-z0-9\s+-]/g, ' ')
    .split(/\s+/)
    .filter((token) => token.length >= 3 && !STOP.has(token))
  for (const token of tokens) {
    push('signal', token)
    if (angles.length >= max) break
  }

  if (angles.length === 0) {
    push('fallback', 'need')
    push('fallback', 'looking')
    push('fallback', 'price')
  }

  return angles.slice(0, max)
}

function extractPhrases(text: string): string[] {
  const lower = text.toLowerCase()
  const candidates = [
    /rider\s+track\w*/i,
    /logistics?/i,
    /fleet\w*/i,
    /dispatch\w*/i,
    /deliver\w*/i,
    /courier\w*/i,
    /warehouse\w*/i,
    /payment\w*/i,
    /pricing|price/i,
    /hiring|recruit\w*/i,
  ]
  const out: string[] = []
  for (const re of candidates) {
    const match = lower.match(re)
    if (match?.[0]) out.push(match[0].trim())
  }
  return out
}

/** Merge multi-angle hits into unique speakers ranked by hit fan-out. */
export function assembleWaveSpeakers(hits: WaveHit[], maxSpeakers = 20): WaveSpeaker[] {
  const byHandle = new Map<string, WaveSpeaker>()
  for (const hit of hits) {
    const key = hit.handle.trim()
    if (!key) continue
    const prior = byHandle.get(key)
    if (!prior) {
      byHandle.set(key, {
        handle: key,
        name: hit.name,
        ...(hit.memberId ? { memberId: hit.memberId } : {}),
        hitCount: 1,
        angles: [hit.angle],
        sampleQuotes: [hit.text.slice(0, 160)],
      })
      continue
    }
    byHandle.set(key, {
      ...prior,
      hitCount: prior.hitCount + 1,
      angles: prior.angles.includes(hit.angle) ? prior.angles : [...prior.angles, hit.angle],
      sampleQuotes:
        prior.sampleQuotes.length >= 3
          ? prior.sampleQuotes
          : [...prior.sampleQuotes, hit.text.slice(0, 160)],
      ...(hit.memberId && !prior.memberId ? { memberId: hit.memberId } : {}),
    })
  }

  return [...byHandle.values()]
    .sort((a, b) => b.hitCount - a.hitCount || b.angles.length - a.angles.length)
    .slice(0, Math.max(1, Math.min(maxSpeakers, 40)))
}

/** True when a wave looks weak and the agent should refine / try live probe. */
export function isWeakWave(speakers: WaveSpeaker[], minSpeakers = 3): boolean {
  return speakers.length < minSpeakers
}

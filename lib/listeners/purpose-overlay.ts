/**
 * Turn a long listener purpose essay into short ICP chips for the custom Targeting Brief.
 * Keeps project defaults intact — these chips are additive overlays.
 */

const MAX_CHIP = 72
const MAX_POSITIVE = 12
const MAX_EXCLUSIONS = 10

export function extractPurposeOverlay(purpose: string): {
  positiveCriteria: string[]
  negativeExclusions: string[]
} {
  const text = purpose.replace(/\r\n/g, '\n').trim()
  if (!text) return { positiveCriteria: [], negativeExclusions: [] }

  const positiveCriteria: string[] = []
  const negativeExclusions: string[] = []
  let mode: 'positive' | 'negative' = 'positive'

  for (const rawLine of text.split('\n')) {
    const line = rawLine.trim()
    if (!line) continue

    if (/^(important\s+exclusion|do not target|do not |exclude|never target)/i.test(line)) {
      mode = 'negative'
      const after = line
        .replace(/^(important\s+exclusion:?|do not target:?|do not:?|exclude:?|never target:?)\s*/i, '')
        .trim()
      if (after) pushChip(negativeExclusions, after, MAX_EXCLUSIONS)
      continue
    }

    if (/^(prioritize|the main target|ideal lead|only flag|for each qualified)/i.test(line)) {
      mode = 'positive'
    }

    const bullet = line.match(/^[-*•]\s+(.+)$/)
    if (bullet?.[1]) {
      pushChip(mode === 'negative' ? negativeExclusions : positiveCriteria, bullet[1], mode === 'negative' ? MAX_EXCLUSIONS : MAX_POSITIVE)
      continue
    }

    // Short standalone sentences can become chips when under the limit.
    if (line.length <= MAX_CHIP && !/[.!?]$/.test(line) && line.split(/\s+/).length <= 12) {
      pushChip(mode === 'negative' ? negativeExclusions : positiveCriteria, line, mode === 'negative' ? MAX_EXCLUSIONS : MAX_POSITIVE)
    }
  }

  // Fallback: if no bullets, pull a few high-signal phrases from the first paragraphs.
  if (positiveCriteria.length === 0) {
    for (const phrase of fallbackPhrases(text)) {
      pushChip(positiveCriteria, phrase, 6)
    }
  }

  return { positiveCriteria, negativeExclusions }
}

function pushChip(target: string[], value: string, max: number): void {
  if (target.length >= max) return
  const chip = sanitizeChip(value)
  if (!chip) return
  const key = chip.toLowerCase()
  if (target.some((item) => item.toLowerCase() === key)) return
  target.push(chip)
}

function sanitizeChip(value: string): string {
  const cleaned = value
    .replace(/\*\*/g, '')
    .replace(/^[\d.)\s]+/, '')
    .replace(/\s+/g, ' ')
    .trim()
  if (cleaned.length < 4) return ''
  if (cleaned.length <= MAX_CHIP) return cleaned
  return `${cleaned.slice(0, MAX_CHIP - 1).trim()}…`
}

function fallbackPhrases(text: string): string[] {
  const lower = text.toLowerCase()
  const candidates = [
    lower.includes('fleet') ? 'Fleet / dispatch business owners' : '',
    lower.includes('rider') && lower.includes('manage') ? 'Manages multiple delivery riders' : '',
    lower.includes('logistics') ? 'Independent logistics operators' : '',
    lower.includes('gofernets') ? 'Exclude Gofernets staff & promos' : '',
    lower.includes('ordinary individual riders') || lower.includes('do not target ordinary')
      ? 'Exclude ordinary individual riders'
      : '',
  ]
  return candidates.filter(Boolean)
}

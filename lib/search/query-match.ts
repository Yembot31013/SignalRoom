import { normalizePhoneHandle } from '@/lib/leads/extract-phone'

/** Digits only — for phone / handle comparisons. */
export function digitsOnly(value: string): string {
  return value.replace(/\D/g, '')
}

/** True when two phone-like strings refer to the same handle. */
export function phonesMatch(left: string, right: string): boolean {
  const a = normalizePhoneHandle(left.startsWith('export:') ? left.slice(7) : left)
  const b = normalizePhoneHandle(right.startsWith('export:') ? right.slice(7) : right)
  if (!a || !b || a.length < 10 || b.length < 10) return false
  return a === b || a.endsWith(b) || b.endsWith(a)
}

/**
 * Smart text match for roster/archive search:
 * - substring
 * - phone digit equality / containment
 * - token match (any token ≥3 chars)
 * - fuzzy word prefix (clement ↔ clemento)
 */
export function textMatchesQuery(haystack: string, query: string): boolean {
  const hay = haystack.toLowerCase()
  const needle = query.trim().toLowerCase()
  if (!needle) return true
  if (hay.includes(needle)) return true

  const needleDigits = digitsOnly(needle)
  if (needleDigits.length >= 7) {
    const hayDigits = digitsOnly(hay)
    if (
      hayDigits.includes(needleDigits) ||
      needleDigits.includes(hayDigits) ||
      phonesMatch(hayDigits, needleDigits)
    ) {
      return true
    }
  }

  const tokens = needle.split(/[^a-z0-9+]+/).filter((token) => token.length >= 3)
  if (tokens.length === 0) return false

  const words = hay.split(/[^a-z0-9+]+/).filter(Boolean)
  return tokens.some((token) => {
    if (hay.includes(token)) return true
    return words.some(
      (word) =>
        word.startsWith(token) ||
        (token.startsWith(word) && word.length >= 4) ||
        (token.length >= 5 && word.length >= 5 && levenshteinAtMost(token, word, 1)),
    )
  })
}

/** Light variants so “clement” also tries “clemento”-style stems. */
export function expandQueryVariants(query: string): string[] {
  const base = query.trim().toLowerCase()
  if (!base) return []
  const out = new Set<string>([base])
  for (const token of base.split(/[^a-z0-9+]+/).filter(Boolean)) {
    out.add(token)
    if (token.length >= 5) out.add(token.slice(0, -1))
    if (token.length >= 6) out.add(token.slice(0, -2))
  }
  const digits = digitsOnly(base)
  if (digits.length >= 7) out.add(digits)
  return [...out]
}

function levenshteinAtMost(a: string, b: string, max: number): boolean {
  if (Math.abs(a.length - b.length) > max) return false
  if (a === b) return true
  const rows = a.length + 1
  const cols = b.length + 1
  let prev = Array.from({ length: cols }, (_, i) => i)
  for (let i = 1; i < rows; i += 1) {
    const cur = [i]
    let rowMin = i
    for (let j = 1; j < cols; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1
      const next = Math.min(prev[j]! + 1, cur[j - 1]! + 1, prev[j - 1]! + cost)
      cur.push(next)
      rowMin = Math.min(rowMin, next)
    }
    if (rowMin > max) return false
    prev = cur
  }
  return (prev[b.length] ?? max + 1) <= max
}

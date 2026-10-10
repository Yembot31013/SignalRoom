/**
 * Pull plausible WhatsApp/phone handles from free text (referrals, shared contacts).
 * Normalizes Nigerian local 0… numbers to 234… when obvious.
 */

export function extractPhoneCandidates(text: string): string[] {
  const raw = text.replace(/\s+/g, ' ')
  const matches = raw.match(
    /(?:\+?\d{1,3}[\s-]?)?(?:\(?\d{2,4}\)?[\s-]?)?\d{3,4}[\s-]?\d{3,4}(?:[\s-]?\d{1,4})?/g,
  )
  if (!matches) return []

  const seen = new Set<string>()
  const out: string[] = []
  for (const match of matches) {
    const normalized = normalizePhoneHandle(match)
    if (!normalized || seen.has(normalized)) continue
    // Avoid tiny false positives (years, order ids)
    if (normalized.length < 10 || normalized.length > 15) continue
    seen.add(normalized)
    out.push(normalized)
  }
  return out
}

export function normalizePhoneHandle(value: string): string {
  let digits = value.replace(/\D/g, '')
  if (!digits) return ''
  // Nigeria local mobile: 0803… → 234803…
  if (digits.length === 11 && digits.startsWith('0')) {
    digits = `234${digits.slice(1)}`
  }
  return digits
}

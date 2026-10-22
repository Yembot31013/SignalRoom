import { extractPhoneCandidates, normalizePhoneHandle } from '@/lib/leads/extract-phone'
import { PHONE_COUNTRIES } from '@/lib/phone/countries'

/** Longest dial first so e.g. 1268 wins over 1. */
const DIALS_LONGEST_FIRST = [...new Set(PHONE_COUNTRIES.map((row) => row.dial))].sort(
  (a, b) => b.length - a.length,
)

/**
 * WhatsApp DM destination Wassender accepts — digits only (e.g. 234801…).
 * Strips JID suffixes and archive `export:` prefixes. Returns null if not sendable.
 *
 * Rejects LID-like / garbage digit strings that only pass a length check
 * (e.g. 19383003619447) by requiring a known country dial + plausible national length.
 */
export function waSendableHandle(raw: string): string | null {
  let value = raw.trim()
  if (!value) return null
  if (value.toLowerCase().startsWith('export:')) {
    value = value.slice('export:'.length).trim()
  }
  value = value
    .replace(/@s\.whatsapp\.net$/i, '')
    .replace(/@c\.us$/i, '')
    .replace(/@lid$/i, '')
    .trim()
  const digits = normalizePhoneHandle(value)
  if (digits.length < 10 || digits.length > 15) return null
  if (!hasPlausibleE164Shape(digits)) return null
  return digits
}

export function isWaSendableHandle(raw: string): boolean {
  return waSendableHandle(raw) !== null
}

/**
 * Prefer a real phone on the handle; otherwise pull one from free text
 * (group posts often include “Call/WhatsApp: 080…”) and validate it.
 */
export function resolveWaSendableHandle(input: {
  handle: string
  texts?: Array<string | null | undefined>
}): string | null {
  const direct = waSendableHandle(input.handle)
  if (direct) return direct
  for (const text of input.texts ?? []) {
    if (!text?.trim()) continue
    for (const candidate of extractPhoneCandidates(text)) {
      const ok = waSendableHandle(candidate)
      if (ok) return ok
    }
  }
  return null
}

function hasPlausibleE164Shape(digits: string): boolean {
  for (const dial of DIALS_LONGEST_FIRST) {
    if (!digits.startsWith(dial)) continue
    const national = digits.slice(dial.length)
    if (isPlausibleNational(dial, national)) return true
  }
  return false
}

/** Conservative national lengths — prefer missing a lead over inventing a DM target. */
function isPlausibleNational(dial: string, national: string): boolean {
  if (!national || !/^\d+$/.test(national)) return false
  // NANP, including territories stored as 1242 / 1268: the full number is always 11 digits.
  // A 15-digit string that merely starts with 1242 is a WhatsApp LID, not a Bahamas mobile.
  if (dial.startsWith('1')) return national.length === 11 - dial.length
  // Nigeria mobiles: 10 national digits after 234.
  if (dial === '234') return national.length === 10
  // Most other mobiles land in 8–11; 12+ is usually LID / opaque WA id noise.
  return national.length >= 8 && national.length <= 11
}

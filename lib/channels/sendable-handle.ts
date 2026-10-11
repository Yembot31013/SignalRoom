import { normalizePhoneHandle } from '@/lib/leads/extract-phone'

/**
 * WhatsApp DM destination Wassender accepts — digits only (e.g. 234801…).
 * Strips JID suffixes and archive `export:` prefixes. Returns null if not sendable.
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
  return digits
}

export function isWaSendableHandle(raw: string): boolean {
  return waSendableHandle(raw) !== null
}

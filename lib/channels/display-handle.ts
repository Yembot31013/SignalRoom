/** Pretty phone/handle for roster UI — strips WhatsApp JID suffixes. */
export function displayHandle(raw: string): string {
  return raw
    .replace(/@s\.whatsapp\.net$/i, '')
    .replace(/@g\.us$/i, '')
    .replace(/@lid$/i, '')
    .replace(/@c\.us$/i, '')
    .trim()
}

export function memberDisplayName(name: string, channelUserId: string): string {
  const handle = displayHandle(channelUserId)
  const cleaned = name.replace(/@s\.whatsapp\.net$/i, '').trim()
  if (!cleaned || cleaned === channelUserId || cleaned === handle) return handle
  if (cleaned.includes('@')) return handle
  return cleaned
}

/** True when a “name” is really just digits / a phone-looking id. */
export function looksLikePhoneLabel(value: string): boolean {
  const cleaned = displayHandle(value).replace(/[\s()+-]/g, '')
  if (!cleaned) return true
  return /^\d{7,15}$/.test(cleaned)
}

/**
 * Prefer a human push-name / business name over a bare phone label.
 * Never downgrade a real name to digits when the webhook only has the JID.
 */
export function preferHumanDisplayName(
  current: string | undefined,
  candidate: string | undefined,
): string {
  const cur = (current ?? '').trim()
  const next = (candidate ?? '').trim()
  if (!next) return cur
  if (!cur) return next
  if (looksLikePhoneLabel(cur) && !looksLikePhoneLabel(next)) return next
  if (looksLikePhoneLabel(next) && !looksLikePhoneLabel(cur)) return cur
  return next.length >= cur.length ? next : cur
}

/**
 * Mind/roster title. A human or business name wins.
 * A raw WhatsApp LID is not a phone and must not be the headline.
 */
export function contactCardTitle(input: {
  name: string
  channelUserId: string
  company?: string
}): string {
  const label = memberDisplayName(input.name, input.channelUserId)
  if (!looksLikePhoneLabel(label)) return label
  const company = input.company?.trim() ?? ''
  if (company && !looksLikePhoneLabel(company)) return company
  return 'WhatsApp contact'
}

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

/**
 * Strip WhatsApp export placeholders and AI-looking punctuation from text
 * we might cite in outreach drafts or Mind snippets.
 */

const MEDIA_PLACEHOLDER =
  /^(?:<media omitted>|media omitted|image omitted|video omitted|audio omitted|sticker omitted|gif omitted|document omitted|contact card omitted|location omitted|\(file attached\))$/i

const MEDIA_INLINE =
  /<\/?media omitted>|media omitted|image omitted|video omitted|audio omitted|sticker omitted/gi

/** True when the whole message is a non-text WhatsApp export stub. */
export function isMediaPlaceholderText(text: string): boolean {
  const cleaned = text.replace(/\s+/g, ' ').trim()
  if (!cleaned) return true
  return MEDIA_PLACEHOLDER.test(cleaned)
}

/** Prefer real speech for pain/signal; never cite export stubs. */
export function usableSignalText(
  text: string | undefined | null,
  fallback = 'your note',
): string {
  const raw = (text ?? '').replace(/\s+/g, ' ').trim()
  if (!raw || isMediaPlaceholderText(raw)) return fallback
  const withoutMedia = raw.replace(MEDIA_INLINE, ' ').replace(/\s+/g, ' ').trim()
  if (!withoutMedia || isMediaPlaceholderText(withoutMedia)) return fallback
  return withoutMedia
}

/** Chat-native punctuation — no em/en dashes or double hyphens. Preserves newlines. */
export function toChatPunctuation(text: string): string {
  return text
    .split('\n')
    .map((line) =>
      line
        .replace(/\u2014|\u2013/g, ', ')
        .replace(/\s*--\s*/g, ', ')
        .replace(/\s+,/g, ',')
        .replace(/,\s*,/g, ',')
        .replace(/[^\S\n]+/g, ' ')
        .trim(),
    )
    .join('\n')
    .trim()
}

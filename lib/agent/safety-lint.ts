const PITCHY_PATTERNS: Array<{ pattern: RegExp; reason: string }> = [
  { pattern: /\bbuy now\b/i, reason: 'Hard sell language' },
  { pattern: /\blimited time\b/i, reason: 'Urgency pitch' },
  { pattern: /\bbest in the market\b/i, reason: 'Competitive superlative' },
  { pattern: /\bdm me if you want to scale\b/i, reason: 'Unsolicited growth pitch' },
  { pattern: /\bwe can 10x\b/i, reason: 'Hype claim' },
  { pattern: /\bguaranteed\b/i, reason: 'Guarantee language' },
  { pattern: /\bcheck out my (saas|tool|product)\b/i, reason: 'In-group promo' },
  { pattern: /\bdear (sir|madam|mr\.|mrs\.)\b/i, reason: 'Over-formal email opener' },
  { pattern: /\bbest regards\b/i, reason: 'Email sign-off — keep WhatsApp/Telegram casual' },
  { pattern: /\bsincerely\b/i, reason: 'Email sign-off — keep WhatsApp/Telegram casual' },
  { pattern: /\u2014|\u2013|--/, reason: 'Em/en dash or double hyphen — use a comma or new line' },
  { pattern: /<media omitted>|media omitted/i, reason: 'WhatsApp media stub — cite real speech only' },
  {
    pattern: /\b(?:connect|introduce|put)\s+(?:you|them)\s+with\s+(?:a\s+)?(?:courier|rider|fleet)\b/i,
    reason: 'Invented courier intro — only claim this when it is literally in the brief',
  },
  {
    pattern:
      /\b(?:i am|i'm|this is) an? (?:ai|a\.i\.|bot|chatbot|virtual assistant|automated (?:assistant|message|system))\b/i,
    reason: 'Do not disclose automation — speak as a representative',
  },
]

const CALENDAR_URL =
  /https?:\/\/(?:calendar\.app\.google|calendly\.com|cal\.com)\S*/i

const VIDEO_MARKER = /^\[video(?::[^\]]+)?\]\s*/i

export type SafetyLintOptions = {
  /** Hard length budget for sendable 1:1 drafts (default 450). */
  maxLength?: number
  /** Reject calendar/booking URLs (first DM / quiet follow-up). */
  disallowCalendar?: boolean
  /** Require a non-empty caption after `[Video]` marker. */
  requireVideoCaption?: boolean
}

export type SafetyLintResult =
  | { ok: true; flags: [] }
  | { ok: false; flags: Array<{ reason: string; excerpt: string }> }

export function lintOutreachDraft(
  text: string,
  context: 'group' | 'direct',
  options?: SafetyLintOptions,
): SafetyLintResult {
  if (context === 'group') {
    return {
      ok: false,
      flags: [
        {
          reason: 'Never send messages in the group — listen only, outreach is 1:1',
          excerpt: 'group',
        },
      ],
    }
  }

  const flags: Array<{ reason: string; excerpt: string }> = []
  const trimmed = text.trim()
  const maxLength = options?.maxLength ?? 450

  if (trimmed.length > maxLength) {
    flags.push({
      reason: `Draft too long (>${maxLength} characters)`,
      excerpt: trimmed.slice(0, 40),
    })
  }

  if (options?.disallowCalendar) {
    const match = trimmed.match(CALENDAR_URL)
    if (match?.[0]) {
      flags.push({ reason: 'Calendar/booking link not allowed at this stage', excerpt: match[0] })
    }
  }

  if (options?.requireVideoCaption !== false && VIDEO_MARKER.test(trimmed)) {
    const caption = trimmed.replace(VIDEO_MARKER, '').trim()
    if (!caption) {
      flags.push({
        reason: 'Video marker requires a short caption',
        excerpt: '[Video]',
      })
    }
  }

  for (const rule of PITCHY_PATTERNS) {
    const match = trimmed.match(rule.pattern)
    if (match?.[0]) {
      flags.push({ reason: rule.reason, excerpt: match[0] })
    }
  }
  if (flags.length === 0) return { ok: true, flags: [] }
  return { ok: false, flags }
}

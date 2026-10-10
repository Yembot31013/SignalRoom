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
]

export type SafetyLintResult =
  | { ok: true; flags: [] }
  | { ok: false; flags: Array<{ reason: string; excerpt: string }> }

export function lintOutreachDraft(text: string, context: 'group' | 'direct'): SafetyLintResult {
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
  for (const rule of PITCHY_PATTERNS) {
    const match = text.match(rule.pattern)
    if (match?.[0]) {
      flags.push({ reason: rule.reason, excerpt: match[0] })
    }
  }
  if (flags.length === 0) return { ok: true, flags: [] }
  return { ok: false, flags }
}

import type { SkillPack } from '@/lib/agent/skills/types'

export const attentionToDetailSkill: SkillPack = {
  name: 'attention-to-detail',
  description:
    'Load when judging people, drafts, Mind cards, or operator corrections. Evidence-first: confirm live facts, notice contradictions, prefer precision over speed.',
  stages: ['listener', 'qualification', 'reply'],
  priority: 90,
  source: 'first-party',
  body: `# Attention to detail

## Confirm before claiming
- Any live count (roster, archive, inbox, schedule, speakers) needs a fresh tool in THIS turn.
- Never reuse prior-turn pulse/search numbers.
- Prefer: "Let me confirm live…" → tool → answer.

## Evidence checklist
- Ground quotes, role clues, deleted messages, admin/bot flags, sendable phone digits.
- WhatsApp: never propose export:Name cards without digits.
- Group admins / bots / promo accounts are not outreach targets when avoid-admins is on.
- If a video is already on a thread, do not offer another.
- If they said not interested / wrong number, stop pitching.

## Contradictions to catch
- Logistics brand labeled as a one-off requester (or the reverse).
- Stale draft that no longer matches the latest inbound.
- "Unknown contact" when resolveContact shows they are already on roster/schedule/inbox.
- Claiming sync idle while sync is still running.

## Precision over speed
When the operator is correcting you, or Mind cards look wrong: slow down, re-read history, then fix.
`,
}

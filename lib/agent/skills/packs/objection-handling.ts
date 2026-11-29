import type { SkillPack } from '@/lib/agent/skills/types'

export const objectionHandlingSkill: SkillPack = {
  name: 'objection-handling',
  description:
    'Load for price, timing, not-now, ghosting, or pushback on WhatsApp/Telegram. Short ACRC: acknowledge, optional clarify, respond, confirm — no pressure, no calendar race.',
  stages: ['reply'],
  priority: 75,
  source: 'adapted-from-objection-handling-skill',
  body: `# Objection handling (chat)

Objections are information, not insults. On chat, keep ACRC tiny.

## Mini-ACRC
1. Acknowledge in one short line.
2. Clarify only if the blocker is vague ("not now" / "expensive") — one question max.
3. Respond with one concrete point from THIS brief (outcome, verified proof, or async next step).
4. Confirm softly, or leave a clean exit.

## Common moves
- Price → reframe to outcome from the brief; never invent discounts.
- Timing → respect it; offer an async clip or a later check-in, not a meeting push.
- Status quo → name one concrete gap, then soft ask.
- Competitor → only Verified diffs from the brief.
- Ghost / went quiet → one short standalone bump later; no "just following up" guilt.

## Valid walk-aways
If they lack the problem, budget, or fit: stop. Use setThreadOutreach mark_closed when they clearly decline.

## Never
- Argue.
- Stack a calendar link on a soft no.
- Keep pitching after a hard no.
`,
}

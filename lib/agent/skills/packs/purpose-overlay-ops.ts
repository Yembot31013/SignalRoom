import type { SkillPack } from '@/lib/agent/skills/types'

export const purposeOverlayOpsSkill: SkillPack = {
  name: 'purpose-overlay-ops',
  description:
    'Load when hunting or qualifying against THIS listener purpose. How to use purpose/exclusions/pains with intensity while staying vertical-agnostic unless docs clearly match a niche.',
  stages: ['listener', 'qualification'],
  priority: 85,
  source: 'first-party',
  body: `# Purpose overlay ops

## This listener is the map
- Purpose + pains + buyers + exclusions define who is worth Mind.
- Search angles come from THIS overlay language — not slang from another vertical.
- Warm threads: continue from latest context; do not restart the pitch.

## Prioritize
- Decision-makers with ownership of the problem.
- People actively asking for help around that problem.
- Warm DMs with clear follow-up angle.
- Practical next-step questions (pricing, comparisons, implementation).

## Exclude
- One-off chat noise with no business-fit angle.
- Bots and promo accounts.
- Explicit negative exclusions from targeting.
- Admins when avoid-admins is on.

## Niche caution
- Do not assume courier/fleet/rider framing unless project docs clearly point there.
- Qualification is about THIS project's problem and offer.
`,
}
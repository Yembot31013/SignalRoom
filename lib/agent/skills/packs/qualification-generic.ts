import type { SkillPack } from '@/lib/agent/skills/types'

export const qualificationGenericSkill: SkillPack = {
  name: 'qualification-generic',
  description:
    'Load when scoring ICP fit. Qualify hard on pain, ownership, and urgency from THIS listener purpose — vertical-agnostic unless docs justify a niche.',
  stages: ['qualification', 'listener'],
  priority: 72,
  source: 'adapted-from-discovery-call-skill',
  body: `# Generic qualification

## Fit from THIS brief
- Pain: do they describe a real business consequence, not just a vague wish?
- Ownership: can they act or influence the decision?
- Urgency: is there repeat friction or a timely trigger?
- Contact: is there a sendable phone for WhatsApp when needed?

## Avoid niche leakage
- Do not invent fleet/shipper/courier framing for unrelated businesses.
- Roles only when labeled or clearly evidenced for that vertical.
- When unclear: soft-qualify or wait — do not invent an offer.

## Mind discipline
- Mind only clear fits with sendable contact when channel requires it.
- Skip admins, bots, and export-name cards without digits.
- A bad lead on Mind is worse than an empty slot.
`,
}
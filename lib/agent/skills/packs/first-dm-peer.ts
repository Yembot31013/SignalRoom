import type { SkillPack } from '@/lib/agent/skills/types'

export const firstDmPeerSkill: SkillPack = {
  name: 'first-dm-peer',
  description:
    'Load when drafting a cold first DM. Earn a reply, not a sale. Relevant personalization only. One idea, soft ask, no calendar.',
  stages: ['first'],
  priority: 74,
  source: 'adapted-from-cold-email-skill',
  body: `# First DM peer

## Goal
Earn a reply — not a booked meeting, not a full pitch.

## Pattern
- Human open grounded in company/role when known.
- Personalization must change the message (relevant pain/context). Skip empty flattery.
- One rewritten value line from the brief (never paste the full website one-liner).
- Soft CTA that invites a reply before the pitch deepens.

## Don't
- Calendar/booking links on first touch.
- Quote their group post back at them when they already know it.
- Dump feature lists or website copy.
- Multiple asks in one message.
`,
}

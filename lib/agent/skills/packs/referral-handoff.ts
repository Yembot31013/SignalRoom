import type { SkillPack } from '@/lib/agent/skills/types'

export const referralHandoffSkill: SkillPack = {
  name: 'referral-handoff',
  description:
    'Load when someone shares a useful contact/number. Thank them, qualify, resolveContact, openReferralLead only if new. Never invent numbers or duplicates.',
  stages: ['referral', 'reply', 'listener'],
  priority: 77,
  source: 'first-party',
  body: `# Referral handoff

## Pattern
1. Thank them for the help.
2. Qualify the contact briefly if needed.
3. resolveContact before opening anything new.
4. If new → openReferralLead with a natural first-DM draft.
5. If already scheduled/sent/existing → say so; do not duplicate.

## Never
- Invent phone numbers.
- Claim a referral thread exists before openReferralLead says so.
- Paste internal member ids into operator chat.
`,
}

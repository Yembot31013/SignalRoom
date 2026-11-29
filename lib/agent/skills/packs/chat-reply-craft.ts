import type { SkillPack } from '@/lib/agent/skills/types'

export const chatReplyCraftSkill: SkillPack = {
  name: 'chat-reply-craft',
  description:
    'Load when drafting a WhatsApp/Telegram 1:1 reply. Short human chat craft: one idea, earn the next step, soft CTA, no email prose.',
  stages: ['reply', 'first', 'followup'],
  priority: 80,
  source: 'adapted-from-cold-email-and-gtm-chat-patterns',
  body: `# Chat reply craft

## Shape
- One idea per message. Light value + one soft ask.
- Hard length: reply ≤ ~420 chars; value line ≤ ~100.
- Sound like a sharp peer on chat — not email, not a deck.
- Busy people decide in seconds — make the reply easy to answer.

## Do
- Acknowledge what they said, then one concrete next step.
- Earn the next step (clarify / clip / idea) before asking for a meeting.
- Vary closers. Never stamp every draft with the same line.
- Prefer video / one concrete idea before calendar (unless they clearly asked to book).

## Don't
- Walls of text, formal letter openers/closers, or feature dumps.
- Permission-ask loops instead of doing the clear next step.
- Invent prices, customers, partners, or calendar URLs.
- Claim to be automated software.
`,
}

import type { SkillPack } from '@/lib/agent/skills/types'

export const interestToNextStepSkill: SkillPack = {
  name: 'interest-to-next-step',
  description:
    'Load when they show interest (tell me more, pricing, interested). Diagnose lightly, then one concrete next step. Prefer video before calendar.',
  stages: ['reply'],
  priority: 76,
  source: 'adapted-from-discovery-call-and-gtm-conversion',
  body: `# Interest to next step

## Mindset
Diagnose before you pitch deeper. Interest is not a booking cue by itself.

## Pattern
1. Acknowledge the interest briefly.
2. If the need is fuzzy, ask one sharp clarifying question OR give one concrete idea.
3. Soft ask — do not race to book a meeting.

## Order of value
- If pitch video not sent yet and ready: deliver it with [Video] + caption (no permission ask).
- If video already sent: answer + session booking link once.
- Booking only when they clearly want a call/meeting, or after video engagement when the path is session.

## Never
- Feature dump + calendar in one breath.
- Asking "would that be helpful" instead of doing the next step.
`,
}

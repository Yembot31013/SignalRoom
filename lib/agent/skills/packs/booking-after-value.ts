import type { SkillPack } from '@/lib/agent/skills/types'

export const bookingAfterValueSkill: SkillPack = {
  name: 'booking-after-value',
  description:
    'Load when interest is real and/or the pitch video is already on the thread. Answer first, then one booking link for a session. Never race to calendar on cold or soft replies.',
  stages: ['booking', 'reply'],
  priority: 78,
  source: 'first-party',
  body: `# Booking after value

## When booking is OK
- They clearly asked for a call, demo, meeting, or said yes to booking.
- Or the pitch video is already delivered and they engaged again with an open question.

## Pattern
- Answer their latest point in one or two lines.
- Include the booking link once so they can get questions answered in a session.
- Do not send another video.

## When booking is NOT OK
- Soft clarifications ("ok", "tell me more", "we also handle X").
- Identity questions ("who is this?").
- Hard no / not interested / wrong number.
`,
}

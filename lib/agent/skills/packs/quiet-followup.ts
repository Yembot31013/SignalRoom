import type { SkillPack } from '@/lib/agent/skills/types'

export const quietFollowupSkill: SkillPack = {
  name: 'quiet-followup',
  description:
    'Load for quiet follow-up bumps after first DM with no reply. Each bump must stand alone with a new light angle. Know when to stop.',
  stages: ['followup'],
  priority: 70,
  source: 'adapted-from-outbound-sequence-and-cold-email',
  body: `# Quiet follow-up

## Principles
- The follow-up IS part of the campaign — but each touch must stand alone.
- Never write empty "just following up" / "bumping this".
- Short: 1–2 lines. Soft yes/no. No calendar.

## Pattern
- Re-anchor the same pain lightly OR offer one new light reason (short clip if ready).
- Invite a clear yes or pass.
- If they pass: soft exit. If hard no: setThreadOutreach mark_closed.

## Requester / one-off service ask
- Ask if they already got help and, if yes, that contact.
- No pitch video, one-pager, or calendar.

## Stop rules
- After max quiet follow-ups / engaged nudges, stop.
- Circling with no new fact → one leave-it line, then stop.
`,
}

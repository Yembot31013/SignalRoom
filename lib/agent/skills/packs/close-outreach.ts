import type { SkillPack } from '@/lib/agent/skills/types'

export const closeOutreachSkill: SkillPack = {
  name: 'close-outreach',
  description:
    'Load when deciding whether to soft-exit a looping chat vs hard-stop outreach (pause / not interested / wrong number). Explains setThreadOutreach vs a polite leave-it draft.',
  stages: ['stalled', 'reply', 'listener'],
  priority: 93,
  source: 'first-party',
  body: `# Close outreach (soft vs hard)

This does NOT close WhatsApp/Telegram. It controls OUR drafting and sending.

## Soft exit (draft only)
Use when the chat is circling with no new fact, but they did not hard-decline.
- One polite leave-it line.
- Do not pitch again.
- Do not call setThreadOutreach unless the operator asks to freeze the thread.

## Hard stop (use setThreadOutreach)
- They said not interested / stop messaging → action=mark_closed
- Wrong number / wrong person → action=mark_wrong_number
- Operator says pause / freeze / stop for now → action=pause
- Operator wants to continue later → action=resume

## After hard stop
- Queued sends are cancelled.
- No more auto drafts or quiet follow-ups until resumed (or a new operator action).
- Do not write "we'll close your file" after a hard no — silence is better than another lap.
`,
}

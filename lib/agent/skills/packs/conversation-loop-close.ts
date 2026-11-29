import type { SkillPack } from '@/lib/agent/skills/types'

export const conversationLoopCloseSkill: SkillPack = {
  name: 'conversation-loop-close',
  description:
    'Load when the chat is circling with no new information. Soft exit in one line. For hard declines use setThreadOutreach, not another draft lap.',
  stages: ['stalled', 'reply'],
  priority: 92,
  source: 'first-party',
  body: `# Conversation loop close

## Detect
- Same greeting or same offer repeating.
- No new fact from either side.
- Permission-ask loops already tried.

## Soft exit (default)
- One clean leave-it line.
- Stop pitching. Do not ask another question.
- Do not tell them you think they are automated.

## Hard stop
If they declined / wrong number / operator wants freeze:
- Use setThreadOutreach (mark_closed / mark_wrong_number / pause).
- Do not send "we'll close your file" after a hard no.
`,
}

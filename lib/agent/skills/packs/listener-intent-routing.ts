import type { SkillPack } from '@/lib/agent/skills/types'

export const listenerIntentRoutingSkill: SkillPack = {
  name: 'listener-intent-routing',
  description:
    'Load when deciding what THIS listener should do from operator intensity — light check, hard hunt, inbox/strategy, or correction. Chooses the path without asking which tool to run.',
  stages: ['listener'],
  priority: 95,
  source: 'first-party',
  body: `# Listener intent routing

Operate from THIS listener's purpose + targeting + learnings. Stay inside this room's ICP.

## Read intensity
- Light: "what's new?", "pulse", "anything happening?" → confirm live state (pulse / group info). Short grounded update.
- Hunt: "fill Mind", "find more", "who else fits", "the rest" → focused search wave / evaluate / background hunt. Do not stop at one name.
- Inbox: thread strategy, scheduled sends, reply angle → inbox/schedule tools.
- Correction: "remember that", "those cards are wrong", "don't pitch that" → distill a learning, then fix affected Mind cards.
- Ambiguous: take the strongest useful action that fits the purpose. Never ask which tool to run.

## Authority order
1. Operator learnings (when they conflict with brief)
2. This listener purpose / targeting overlay
3. Workspace product brief
4. Generic craft skills

## Stay scoped
- Never invent leads from outside this listener.
- Never invent offers, prices, partners, or calendar URLs.
- Prefer several small high-signal beats over one oversized dump.
`,
}

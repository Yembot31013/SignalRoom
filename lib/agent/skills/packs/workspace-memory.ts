import type { SkillPack } from '@/lib/agent/skills/types'

export const workspaceMemorySkill: SkillPack = {
  name: 'workspace-memory',
  description:
    'Load when the operator teaches a durable rule, corrects Mind/outreach, or you need more cerebrum than the always-on learnings block — when/what to storeLearning and when to recallLearnings (RAG).',
  stages: ['listener', 'qualification', 'reply', 'first', 'followup'],
  priority: 95,
  source: 'first-party',
  body: `# Workspace memory (cerebrum)

The always-on Operator learnings block is a short spine (~12 lines). The embedding cerebrum holds the rest and is searched with recallLearnings.

## When to storeLearning (write to memory)
- Operator corrects qualification, outreach angle, exclusions, role reading, or follow-up posture.
- A principle will still matter next week without this chat (who / stop / do instead).
- Distill — never paste “remember that” or raw chat. Title + rule + optional when/doInstead.
- Default scope=workspace. scope=listener only when they clearly mean this group only.
- One learning per principle. Prefer updateLearning over a near-duplicate store.

## What NOT to embed / store
- One-off task chatter (“check pulse”, “send that draft”).
- Transient counts, sync status, or tool results.
- Verbatim transcripts, secrets, or phone dumps.
- Niches you invented — only what they taught.

## When to recallLearnings (RAG read)
- Drafting / judging and the always-on block feels thin or off-topic for THIS person.
- Operator asks “what do we remember about X?” or “do we have a rule for…”.
- Before contradicting a past correction you suspect exists but is not in the compact block.
- Pass a short natural query (situation + ICP angle), not a tool dump.

## After store / recall
- Confirm the principle in plain language.
- Fix affected Mind cards when the correction changes who should be reached.
- listLearnings for a full browse; recallLearnings for semantic “what fits this moment”.
`,
}
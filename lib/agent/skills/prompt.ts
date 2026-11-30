import { listSkillMetadata } from '@/lib/agent/skills/catalog'
import type { SkillMetadata } from '@/lib/agent/skills/types'

/** Compact skill index for the always-on system prompt. */
export function buildSkillsPrompt(skills: SkillMetadata[] = listSkillMetadata()): string {
  if (skills.length === 0) return ''
  const lines = skills.map((skill) => `- ${skill.name}: ${skill.description}`)
  return [
    '## Skills (progressive disclosure)',
    'Use loadSkill when a turn needs specialized craft (personality, memory/cerebrum, intent routing, detail, drafting, booking, loops, referrals).',
    'Load only what this turn needs — do not load every skill.',
    'Hard send/stop/booking/video rules in the product still win over skill advice.',
    'Available skills:',
    ...lines,
  ].join('\n')
}

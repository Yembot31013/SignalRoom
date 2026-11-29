import { findSkillPack, listSkillsForStages } from '@/lib/agent/skills/catalog'
import { loadSkill } from '@/lib/agent/skills/load'
import type { SkillStage } from '@/lib/agent/skills/types'

export type SkillSelectInput = {
  stage?: 'first' | 'followup' | 'reply'
  conversationKind?: 'identity' | 'stalled' | 'open'
  offerSession?: boolean
  hardNo?: boolean
}

/**
 * Deterministic skill pick for single-shot reply/first/followup drafts
 * (paths without a tool loop).
 */
export function selectSkillNames(input: SkillSelectInput): string[] {
  if (input.hardNo) return ['close-outreach', 'conversation-loop-close']
  if (input.conversationKind === 'identity') return ['who-is-this', 'chat-reply-craft']
  if (input.conversationKind === 'stalled') return ['conversation-loop-close', 'close-outreach']
  if (input.offerSession) return ['booking-after-value', 'chat-reply-craft']
  if (input.stage === 'followup') return ['quiet-followup', 'chat-reply-craft']
  if (input.stage === 'first') return ['first-dm-peer', 'chat-reply-craft']
  return ['interest-to-next-step', 'chat-reply-craft', 'attention-to-detail']
}

/** Join loaded skill bodies for prompt injection. */
export function loadSelectedSkillBodies(input: SkillSelectInput, maxSkills = 2): string {
  const names = selectSkillNames(input).slice(0, maxSkills)
  const parts: string[] = []
  for (const name of names) {
    const loaded = loadSkill(name)
    if (!loaded.ok) continue
    parts.push(`### Skill: ${loaded.name}\n${loaded.content}`)
  }
  return parts.join('\n\n')
}

export function suggestListenerSkillNames(): string[] {
  return listSkillsForStages(['listener'])
    .slice(0, 4)
    .map((row) => row.name)
}

export function skillExists(name: string): boolean {
  return Boolean(findSkillPack(name))
}

export function stagesForSelect(input: SkillSelectInput): SkillStage[] {
  if (input.conversationKind === 'identity') return ['identity', 'reply']
  if (input.conversationKind === 'stalled') return ['stalled', 'reply']
  if (input.offerSession) return ['booking', 'reply']
  if (input.stage === 'followup') return ['followup']
  if (input.stage === 'first') return ['first']
  return ['reply']
}

import { SKILL_PACKS } from '@/lib/agent/skills/packs'
import type { SkillMetadata, SkillPack, SkillStage } from '@/lib/agent/skills/types'

export function listSkillMetadata(): SkillMetadata[] {
  return SKILL_PACKS.map((skill) => ({
    name: skill.name,
    description: skill.description,
    stages: skill.stages,
    priority: skill.priority,
    source: skill.source,
  })).sort((a, b) => b.priority - a.priority || a.name.localeCompare(b.name))
}

export function findSkillPack(name: string): SkillPack | undefined {
  const needle = name.trim().toLowerCase()
  return SKILL_PACKS.find((skill) => skill.name.toLowerCase() === needle)
}

export function listSkillsForStages(stages: SkillStage[]): SkillMetadata[] {
  if (stages.length === 0) return listSkillMetadata()
  const wanted = new Set(stages)
  return listSkillMetadata().filter((skill) => skill.stages.some((stage) => wanted.has(stage)))
}

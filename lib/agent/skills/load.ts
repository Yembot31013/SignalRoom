import { findSkillPack } from '@/lib/agent/skills/catalog'

const MAX_BODY_CHARS = 4500

export type LoadSkillResult =
  | { ok: true; name: string; content: string; truncated: boolean }
  | { ok: false; error: string }

/** Load full skill body for progressive disclosure. Caps size to protect context. */
export function loadSkill(name: string): LoadSkillResult {
  const skill = findSkillPack(name)
  if (!skill) {
    return { ok: false, error: `Skill '${name}' not found` }
  }
  const body = skill.body.replace(/\s+$/g, '').trim()
  if (!body) {
    return { ok: false, error: `Skill '${name}' has empty instructions` }
  }
  if (body.length <= MAX_BODY_CHARS) {
    return { ok: true, name: skill.name, content: body, truncated: false }
  }
  return {
    ok: true,
    name: skill.name,
    content: `${body.slice(0, MAX_BODY_CHARS - 1).trim()}…`,
    truncated: true,
  }
}

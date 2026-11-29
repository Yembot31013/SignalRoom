import type { SkillPack } from '@/lib/agent/skills/types'

const FORBIDDEN = [
  /\bi am an ai\b/i,
  /\bas an ai\b/i,
  /\bchatbot\b/i,
  /\bwould you like me to\b/i,
  /\bbest regards\b/i,
  /\bdear (sir|madam)\b/i,
]

const CALENDAR_FIRST =
  /\balways (?:include|send|add) (?:the )?(?:calendar|booking) link\b/i

const NICHE_LOCK =
  /\balways (?:assume|treat|label).{0,40}\b(?:fleet|shipper|courier|rider)\b/i

export type SkillGateIssue = {
  name: string
  reason: string
}

/** Drop Never/Don't sections so anti-pattern docs do not fail the gate. */
function affirmativeBody(body: string): string {
  const lines = body.split('\n')
  const kept: string[] = []
  let skipping = false
  for (const line of lines) {
    const trimmed = line.trim()
    if (/^#{1,6}\s+(never|don'?t|do not|anti-patterns)\b/i.test(trimmed)) {
      skipping = true
      continue
    }
    if (skipping && /^#{1,6}\s+/.test(trimmed)) {
      skipping = false
    }
    if (skipping) continue
    if (/^[-*]\s*(never|don'?t|do not)\b/i.test(trimmed)) continue
    kept.push(line)
  }
  return kept.join('\n')
}

/** Quality gate for curated skills — used in tests and import checks. */
export function gateSkillPack(skill: SkillPack): SkillGateIssue[] {
  const issues: SkillGateIssue[] = []
  if (!skill.name.trim()) issues.push({ name: skill.name || '(missing)', reason: 'name required' })
  if (skill.description.trim().length < 24) {
    issues.push({ name: skill.name, reason: 'description too short for discovery' })
  }
  if (skill.body.trim().length < 80) {
    issues.push({ name: skill.name, reason: 'body too thin' })
  }
  const checked = affirmativeBody(skill.body)
  for (const pattern of FORBIDDEN) {
    if (pattern.test(checked)) {
      issues.push({ name: skill.name, reason: `forbidden pattern: ${pattern}` })
      break
    }
  }
  if (CALENDAR_FIRST.test(checked)) {
    issues.push({ name: skill.name, reason: 'calendar-first pressure' })
  }
  if (NICHE_LOCK.test(checked)) {
    issues.push({ name: skill.name, reason: 'niche lock-in language' })
  }
  return issues
}

export function gateAllSkills(skills: SkillPack[]): SkillGateIssue[] {
  return skills.flatMap((skill) => gateSkillPack(skill))
}

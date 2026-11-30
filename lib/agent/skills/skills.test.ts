import { describe, expect, it } from 'vitest'
import { SKILL_PACKS } from '@/lib/agent/skills/packs'
import { listSkillMetadata, findSkillPack } from '@/lib/agent/skills/catalog'
import { gateAllSkills } from '@/lib/agent/skills/gate'
import { loadSkill } from '@/lib/agent/skills/load'
import { buildSkillsPrompt } from '@/lib/agent/skills/prompt'
import { selectSkillNames, loadSelectedSkillBodies } from '@/lib/agent/skills/select'

describe('agent skills catalog', () => {
  it('lists unique skill metadata with descriptions', () => {
    const rows = listSkillMetadata()
    expect(rows.length).toBe(SKILL_PACKS.length)
    const names = rows.map((row) => row.name)
    expect(new Set(names).size).toBe(names.length)
    expect(rows.every((row) => row.description.length >= 24)).toBe(true)
    expect(names).toContain('teammate-personality')
    expect(names).toContain('workspace-memory')
    expect(names).toContain('listener-intent-routing')
    expect(names).toContain('attention-to-detail')
    expect(names).toContain('close-outreach')
  })

  it('loads a known skill and rejects unknown names', () => {
    const ok = loadSkill('teammate-personality')
    expect(ok.ok).toBe(true)
    if (ok.ok) {
      expect(ok.content).toMatch(/sharp teammate/i)
      expect(ok.truncated).toBe(false)
    }
    expect(loadSkill('missing-skill').ok).toBe(false)
  })

  it('passes the quality gate for all first-party packs', () => {
    expect(gateAllSkills(SKILL_PACKS)).toEqual([])
  })

  it('keeps the system prompt index compact (names only, not full bodies)', () => {
    const prompt = buildSkillsPrompt()
    expect(prompt).toMatch(/progressive disclosure/i)
    expect(prompt).toMatch(/loadSkill/)
    expect(prompt).toMatch(/teammate-personality:/)
    expect(prompt).not.toMatch(/## Voice/)
    expect(findSkillPack('booking-after-value')?.body).toMatch(/When booking is OK/)
  })

  it('selects stage-matched skills for reply drafting', () => {
    expect(selectSkillNames({ conversationKind: 'identity' })).toContain('who-is-this')
    expect(selectSkillNames({ conversationKind: 'stalled' })).toEqual(
      expect.arrayContaining(['conversation-loop-close', 'close-outreach']),
    )
    expect(selectSkillNames({ offerSession: true })).toContain('booking-after-value')
    expect(selectSkillNames({ stage: 'followup' })).toContain('quiet-followup')
    const body = loadSelectedSkillBodies({ conversationKind: 'identity' })
    expect(body).toMatch(/Skill: who-is-this/)
    expect(body).not.toMatch(/Skill: quiet-followup/)
  })
})

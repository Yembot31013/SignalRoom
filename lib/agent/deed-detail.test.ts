import { describe, expect, it } from 'vitest'
import { buildDeedDetailView } from '@/lib/agent/deed-detail'

describe('buildDeedDetailView', () => {
  it('renders group info without raw JSON fields as the hero', () => {
    const view = buildDeedDetailView({
      toolName: 'getGroupInfo',
      state: 'output-available',
      input: { reason: 'kickoff' },
      output: {
        found: true,
        name: 'Gofernets Jobs',
        description: 'Community chat',
        memberCount: 530,
        createdAt: '2025-06-23T20:24:28.000Z',
        owner: '234724375187461@lid',
        note: 'Loaded for kickoff.',
      },
    })
    expect(view.title).toBe('Group info')
    expect(view.why).toBe('kickoff')
    expect(view.facts.some((fact) => fact.label === 'Group' && fact.value === 'Gofernets Jobs')).toBe(
      true,
    )
    expect(view.facts.some((fact) => fact.label === 'Members' && fact.value === '530')).toBe(true)
    expect(view.facts.some((fact) => fact.value.includes('@lid'))).toBe(false)
    expect(view.sections[0]?.items[0]?.title).toBe('Community chat')
  })

  it('summarizes pulse counts and recent voices', () => {
    const view = buildDeedDetailView({
      toolName: 'listListenerPulse',
      state: 'output-available',
      input: { reason: 'kickoff' },
      output: {
        memberCount: 530,
        speakingCount: 0,
        messagesTotal: 0,
        excludedCount: 2,
        highIntentCount: 0,
        artifactCount: 0,
        recentSnippets: [],
        note: 'Waiting on webhooks.',
      },
    })
    expect(view.title).toBe('Roster pulse')
    expect(view.note).toMatch(/webhooks/i)
    expect(view.facts.find((fact) => fact.label === 'Members')?.value).toBe('530')
  })
})

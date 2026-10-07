import { describe, expect, it } from 'vitest'
import { mergeTargetingWithProject } from '@/lib/listeners/merge-targeting'
import type { TargetingScope } from '@/lib/schemas'

function scope(partial: Partial<TargetingScope> & Pick<TargetingScope, 'id' | 'name'>): TargetingScope {
  const empty = { selected: [] as string[], description: '', suggestions: [] as string[] }
  return {
    workspaceId: 'ws_1',
    isDefault: false,
    geography: empty,
    companySize: empty,
    decisionMakers: empty,
    painTriggers: empty,
    negativeExclusions: empty,
    ...partial,
  }
}

describe('mergeTargetingWithProject', () => {
  it('fills empty listener fields from project defaults', () => {
    const project = scope({
      id: 'tgt_project',
      name: 'Project',
      isDefault: true,
      offer: 'Fleet OS',
      customerProblem: 'Dispatch chaos',
      bookingLink: 'https://cal.com/kilo',
      geography: { selected: ['Lagos'], description: 'NG', suggestions: ['Lagos'] },
      decisionMakers: { selected: ['Owner'], description: '', suggestions: [] },
      companySize: { selected: [], description: '', suggestions: [] },
      painTriggers: { selected: ['Late POD'], description: '', suggestions: [] },
      negativeExclusions: { selected: ['Riders'], description: '', suggestions: [] },
      exampleClients: ['Acme'],
      positiveCriteria: ['Owns fleet'],
    })
    const listener = scope({
      id: 'tgt_lsn',
      name: 'Fleet listen',
      purpose: 'fleet operators',
      offer: '',
      geography: { selected: [], description: '', suggestions: [] },
      companySize: { selected: [], description: '', suggestions: [] },
      decisionMakers: { selected: [], description: '', suggestions: [] },
      painTriggers: { selected: [], description: '', suggestions: [] },
      negativeExclusions: { selected: [], description: '', suggestions: [] },
    })
    const merged = mergeTargetingWithProject(listener, project)
    expect(merged?.offer).toBe('Fleet OS')
    expect(merged?.customerProblem).toBe('Dispatch chaos')
    expect(merged?.bookingLink).toBe('https://cal.com/kilo')
    expect(merged?.geography.selected).toEqual(['Lagos'])
    expect(merged?.purpose).toBe('fleet operators')
    expect(merged?.exampleClients).toEqual(['Acme'])
  })
})

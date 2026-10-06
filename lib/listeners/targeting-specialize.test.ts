import { describe, expect, it } from 'vitest'
import {
  clampSpecializationToProject,
  purposeOnlySpecialization,
} from '@/lib/listeners/targeting-specialize'
import type { TargetingScope } from '@/lib/schemas'

const project: TargetingScope = {
  id: 'tgt_project',
  workspaceId: 'ws_1',
  name: 'Project defaults',
  isDefault: true,
  offer: 'Dispatch software for courier fleets',
  customerProblem: 'Missed drop-offs and chaotic rider assignment',
  positiveCriteria: ['missed SLAs'],
  geography: { selected: ['Lagos', 'Nigeria'], description: '', suggestions: [] },
  companySize: { selected: ['11-50'], description: '', suggestions: [] },
  decisionMakers: {
    selected: ['Fleet manager', 'Ops lead'],
    description: '',
    suggestions: [],
  },
  painTriggers: {
    selected: ['missed drop-offs', 'manual dispatch'],
    description: '',
    suggestions: [],
  },
  negativeExclusions: {
    selected: ['Students', 'Job seekers'],
    description: '',
    suggestions: [],
  },
}

describe('listener targeting specialization', () => {
  it('keeps purpose overlays inside project geography and buyers', () => {
    const clamped = clampSpecializationToProject(project, {
      name: 'Fleet focus',
      offer: 'Fleet ops',
      customerProblem: 'Dispatch chaos',
      positiveCriteria: ['fleet owners'],
      geography: ['Lagos', 'Mars'],
      companySize: ['11-50', 'enterprise-global'],
      decisionMakers: ['Fleet manager', 'Celebrity'],
      painTriggers: ['missed drop-offs', 'unrelated pain'],
      negativeExclusions: ['Riders only chatting'],
      notes: 'test',
    })
    expect(clamped.geography).toEqual(['Lagos'])
    expect(clamped.decisionMakers).toEqual(['Fleet manager'])
    expect(clamped.painTriggers).toEqual(['missed drop-offs'])
    expect(clamped.negativeExclusions).toEqual(
      expect.arrayContaining(['Students', 'Job seekers', 'Riders only chatting']),
    )
  })

  it('builds a purpose-only specialization from project defaults', () => {
    const specialized = purposeOnlySpecialization(project, 'Focus on fleet operators')
    expect(specialized.name).toContain('Focus on fleet')
    expect(specialized.geography).toEqual(['Lagos', 'Nigeria'])
    expect(specialized.positiveCriteria).toEqual(
      expect.arrayContaining(['missed SLAs', 'Focus on fleet operators']),
    )
  })
})

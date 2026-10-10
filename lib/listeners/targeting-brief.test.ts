import { describe, expect, it } from 'vitest'
import {
  TARGETING_SECTION_KEYS,
  buildTargetingScope,
  countSectionModes,
  deriveSectionModes,
  setAllSectionModes,
  toBriefValues,
  uniqueStrings,
  type TargetingBriefSource,
} from '@/lib/listeners/targeting-brief'
import { targetingScopeSchema } from '@/lib/schemas'

function source(partial: Partial<TargetingBriefSource> = {}): TargetingBriefSource {
  const empty = { selected: [] as string[], description: '', suggestions: [] as string[] }
  return {
    geography: empty,
    companySize: empty,
    decisionMakers: empty,
    painTriggers: empty,
    negativeExclusions: empty,
    ...partial,
  }
}

const project = source({
  id: 'tgt_project',
  name: 'Project',
  isDefault: true,
  bookingLink: 'https://cal.com/kilo/demo',
  offer: 'Fleet OS',
  customerProblem: 'Dispatch chaos',
  geography: { selected: ['Lagos'], description: 'NG', suggestions: ['Lagos', 'Abuja'] },
  painTriggers: { selected: ['Late POD'], description: '', suggestions: [] },
  positiveCriteria: ['Owns fleet'],
  exampleClients: ['Acme'],
})

describe('uniqueStrings', () => {
  it('trims, collapses whitespace, and drops duplicates', () => {
    expect(
      uniqueStrings([
        '  Foo  bar ',
        'Foo bar',
        'Baz',
        '',
        '  ',
        'Baz',
      ]),
    ).toEqual(['Foo bar', 'Baz'])
  })
})

describe('deriveSectionModes', () => {
  it('starts every section as project when the listener mirrors the project', () => {
    const modes = deriveSectionModes(toBriefValues(project), toBriefValues(project))
    expect(Object.values(modes).every((mode) => mode === 'project')).toBe(true)
  })

  it('marks only differing, non-empty sections as custom', () => {
    const listener = source({
      ...project,
      bookingLink: '  https://cal.com/kilo/demo ',
      offer: 'Rider payouts',
      customerProblem: '',
      geography: { selected: ['Lekki'], description: '', suggestions: [] },
      positiveCriteria: ['Owns fleet'],
      exampleClients: [],
    })
    const modes = deriveSectionModes(toBriefValues(project), toBriefValues(listener))
    expect(modes.offer).toBe('custom')
    expect(modes.geography).toBe('custom')
    expect(modes.bookingLink).toBe('project')
    expect(modes.customerProblem).toBe('project')
    expect(modes.positiveCriteria).toBe('project')
    expect(modes.exampleClients).toBe('project')
  })

  it('treats a missing listener as all project', () => {
    const modes = deriveSectionModes(toBriefValues(project), toBriefValues(null))
    expect(countSectionModes(modes)).toEqual({ custom: 0, project: TARGETING_SECTION_KEYS.length })
  })
})

describe('setAllSectionModes / countSectionModes', () => {
  it('sets and counts every section', () => {
    expect(countSectionModes(setAllSectionModes('custom'))).toEqual({
      custom: TARGETING_SECTION_KEYS.length,
      project: 0,
    })
    expect(countSectionModes(setAllSectionModes('project')).custom).toBe(0)
  })
})

describe('buildTargetingScope', () => {
  const listener = source({
    id: 'tgt_lsn',
    name: 'Fleet group',
    listenerId: 'lsn_1',
    parentScopeId: 'tgt_project',
    channel: 'whatsapp',
    purpose: 'fleet operators',
    avoidAdmins: true,
    geography: { selected: ['Lekki'], description: 'Island', suggestions: ['Lekki'] },
  })

  it('uses custom values for custom sections and project values otherwise', () => {
    const custom = { ...toBriefValues(listener), offer: 'Rider payouts', geography: ['Lekki', 'Ikoyi'] }
    const modes = { ...setAllSectionModes('project'), offer: 'custom', geography: 'custom' } as const
    const scope = buildTargetingScope({
      scopeId: 'tgt_lsn',
      workspaceId: 'ws_1',
      listenerName: 'Fleet group',
      modes,
      project,
      listener,
      custom,
    })

    expect(scope.offer).toBe('Rider payouts')
    expect(scope.geography.selected).toEqual(['Lekki', 'Ikoyi'])
    expect(scope.geography.description).toBe('Island')
    expect(scope.customerProblem).toBe('Dispatch chaos')
    expect(scope.painTriggers.selected).toEqual(['Late POD'])
    expect(scope.exampleClients).toEqual(['Acme'])
    expect(scope.isDefault).toBe(false)
    expect(scope.listenerId).toBe('lsn_1')
    expect(scope.parentScopeId).toBe('tgt_project')
    expect(scope.purpose).toBe('fleet operators')
  })

  it('produces a payload accepted by the targeting schema', () => {
    const scope = buildTargetingScope({
      scopeId: 'tgt_lsn',
      workspaceId: 'ws_1',
      listenerName: 'Fleet group',
      modes: setAllSectionModes('project'),
      project,
      listener: null,
      custom: toBriefValues(null),
    })
    expect(targetingScopeSchema.safeParse(scope).success).toBe(true)
    expect(scope.name).toBe('Fleet group')
  })
})

import { describe, expect, it } from 'vitest'
import { emptyProjectDocs } from '@/lib/docs/empty'
import { hydrateTargetingScopes } from '@/lib/listeners/hydrate-targeting'
import type { TargetingScope } from '@/lib/schemas'

function emptyDim() {
  return { selected: [] as string[], description: '', suggestions: [] as string[] }
}

describe('hydrateTargetingScopes', () => {
  it('fills blank project scope fields from workspace docs', () => {
    const docs = emptyProjectDocs('https://kilo.test')
    docs.positioning.oneLiner.value = 'Fleet ops for last-mile'
    docs.positioning.problem.value = 'Missed drop-offs'
    docs.commercial.calendarLink.value = 'https://cal.com/kilo'
    docs.positioning.exampleClients = ['Acme Logistics']
    docs.icp.geographies = ['Lagos']
    docs.icp.decisionMakers = ['Fleet owner']
    docs.icp.painTriggers = ['Late POD']
    docs.icp.exclusions = ['Individual riders']
    docs.icp.companySize.value = '10-50'

    const blank: TargetingScope = {
      id: 'tgt_1',
      workspaceId: 'ws_1',
      name: 'Project defaults',
      isDefault: true,
      geography: emptyDim(),
      companySize: emptyDim(),
      decisionMakers: emptyDim(),
      painTriggers: emptyDim(),
      negativeExclusions: emptyDim(),
    }

    const hydrated = hydrateTargetingScopes('ws_1', docs, [blank])[0]
    expect(hydrated).toBeDefined()
    expect(hydrated!.offer).toBe('Fleet ops for last-mile')
    expect(hydrated!.customerProblem).toBe('Missed drop-offs')
    expect(hydrated!.bookingLink).toBe('https://cal.com/kilo')
    expect(hydrated!.exampleClients).toEqual(['Acme Logistics'])
    expect(hydrated!.geography.selected).toEqual(['Lagos'])
    expect(hydrated!.decisionMakers.selected).toEqual(['Fleet owner'])
    expect(hydrated!.companySize.selected).toEqual(['10-50'])
  })

  it('creates a project scope from docs when none exist', () => {
    const docs = emptyProjectDocs('https://kilo.test')
    docs.positioning.problem.value = 'Chaos'
    const scopes = hydrateTargetingScopes('ws_1', docs, [])
    expect(scopes).toHaveLength(1)
    expect(scopes[0]?.isDefault).toBe(true)
    expect(scopes[0]?.customerProblem).toBe('Chaos')
  })
})

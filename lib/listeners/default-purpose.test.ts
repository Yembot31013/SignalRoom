import { describe, expect, it } from 'vitest'
import { buildDefaultListenerPurpose } from '@/lib/listeners/default-purpose'
import type { TargetingScope } from '@/lib/schemas'

function dim(selected: string[] = []) {
  return { selected, description: '', suggestions: [] as string[] }
}

function scope(partial: Partial<TargetingScope> = {}): TargetingScope {
  return {
    id: 'tgt_1',
    workspaceId: 'ws_1',
    name: 'Project',
    isDefault: true,
    offer: 'Advanced B2B logistics and rider management platform for courier services.',
    customerProblem:
      'Local courier companies in Nigeria struggle with manual dispatch and opaque tracking.',
    geography: dim(['Nigeria']),
    companySize: dim(),
    decisionMakers: dim(['Fleet operators', 'Owners', 'Managers']),
    painTriggers: dim([
      'Struggling with manual dispatch processes',
      'Lack of transparent tracking for deliveries',
    ]),
    negativeExclusions: dim([
      'Individual independent riders (unless part of a managed fleet using Kilo)',
    ]),
    ...partial,
  }
}

describe('buildDefaultListenerPurpose', () => {
  it('builds a structured purpose from the project ICP', () => {
    const text = buildDefaultListenerPurpose(scope())
    expect(text).toMatch(/Fleet operators/i)
    expect(text).toMatch(/Nigeria/i)
    expect(text).toMatch(/Prioritize:/)
    expect(text).toMatch(/Important exclusions:/)
    expect(text).toMatch(/Individual independent riders/i)
    expect(text).toMatch(/fleet businesses in general/i)
    expect(text).toMatch(/send a package|find a courier/i)
  })

  it('covers warm DM check-ins and referral contacts', () => {
    const text = buildDefaultListenerPurpose(scope())
    expect(text).toMatch(/Warm follow-ups & referrals/i)
    expect(text).toMatch(/got anyone yet/i)
    expect(text).toMatch(/resolveContact|openReferralLead/)
  })

  it('still returns a usable purpose when the scope is empty', () => {
    const text = buildDefaultListenerPurpose(null)
    expect(text).toMatch(/Prioritize:/)
    expect(text).toMatch(/Important exclusions:/)
    expect(text.length).toBeGreaterThan(80)
  })

  it('skips weak buyers like Admins and Staff in the hunt focus', () => {
    const text = buildDefaultListenerPurpose(
      scope({
        decisionMakers: dim(['Fleet operators', 'Admins', 'Staff', 'Owners']),
      }),
    )
    expect(text).toMatch(/Fleet operators/)
    expect(text).toMatch(/Owners/)
    expect(text).not.toMatch(/^- Admins running/m)
    expect(text).not.toMatch(/^- Staff running/m)
  })
})

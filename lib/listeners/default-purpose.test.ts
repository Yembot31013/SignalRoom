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
    offer: 'A platform that helps teams run outbound and follow-up without losing context.',
    customerProblem:
      'Teams in Nigeria struggle with manual follow-up and poor visibility across conversations.',
    geography: dim(['Nigeria']),
    companySize: dim(),
    decisionMakers: dim(['Revenue lead', 'Owners', 'Managers']),
    painTriggers: dim([
      'Struggling with manual follow-up',
      'Lack of transparent handoff between team members',
    ]),
    negativeExclusions: dim(['Students asking for assignments']),
    ...partial,
  }
}

describe('buildDefaultListenerPurpose', () => {
  it('builds a structured purpose from the project ICP', () => {
    const text = buildDefaultListenerPurpose(scope())
    expect(text).toMatch(/Revenue lead/i)
    expect(text).toMatch(/Nigeria/i)
    expect(text).toMatch(/Prioritize:/)
    expect(text).toMatch(/Important exclusions:/)
    expect(text).toMatch(/Students asking for assignments/i)
    expect(text).toMatch(/decision authority/i)
    expect(text).toMatch(/active ownership/i)
  })

  it('covers warm DM check-ins and referral contacts', () => {
    const text = buildDefaultListenerPurpose(scope())
    expect(text).toMatch(/Warm follow-ups & referrals/i)
    expect(text).toMatch(/continue from their latest context/i)
    expect(text).toMatch(/resolveContact|openReferralLead/)
  })

  it('still returns a usable purpose when the scope is empty', () => {
    const text = buildDefaultListenerPurpose(null)
    expect(text).toMatch(/Prioritize:/)
    expect(text).toMatch(/Important exclusions:/)
    expect(text.length).toBeGreaterThan(80)
  })

  it('keeps Admins as potentially valid buyers while skipping weak generic roles', () => {
    const text = buildDefaultListenerPurpose(
      scope({
        decisionMakers: dim(['Revenue lead', 'Admins', 'Staff', 'Owners']),
      }),
    )
    expect(text).toMatch(/Revenue lead/)
    expect(text).toMatch(/Owners/)
    expect(text).toMatch(/- Admins with active ownership/i)
    expect(text).not.toMatch(/Bots and promo accounts[\s\S]*Admins/i)
    expect(text).toMatch(/Important exclusions:[\s\S]*- Bots and promo accounts/i)
    expect(text).not.toMatch(/- Staff with active ownership/i)
  })
})

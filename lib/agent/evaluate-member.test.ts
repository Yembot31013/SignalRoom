import { describe, expect, it } from 'vitest'
import { memberMatchesSearch } from '@/lib/agent/evaluate-member'
import type { GroupMember } from '@/lib/schemas'

function member(partial: Partial<GroupMember> = {}): GroupMember {
  return {
    id: 'mem_1',
    workspaceId: 'ws_1',
    listenerId: 'lsn_1',
    channelUserId: '234801',
    name: 'Ada',
    company: '',
    messagesCount: 2,
    status: 'passive',
    aiMindCategory: 'passive',
    aiMindThought: '',
    lastSnippet: 'need cheaper logistics',
    reasoning: '',
    messages: [],
    ...partial,
  }
}

describe('memberMatchesSearch', () => {
  it('filters by query and speaking', () => {
    expect(memberMatchesSearch(member(), { query: 'logistics', speaking: 'speaking' })).toBe(true)
    expect(memberMatchesSearch(member({ messagesCount: 0 }), { speaking: 'speaking' })).toBe(false)
    expect(memberMatchesSearch(member(), { query: 'fleet' })).toBe(false)
  })

  it('matches phone digits and fuzzy name stems', () => {
    const phoneMember = member({
      channelUserId: '2349152696470',
      name: '2349152696470',
      lastSnippet: 'ibeju-lekki jobs',
    })
    expect(memberMatchesSearch(phoneMember, { query: '2349152696470' })).toBe(true)
    expect(memberMatchesSearch(phoneMember, { query: '+234 915 269 6470' })).toBe(true)
    expect(memberMatchesSearch(phoneMember, { query: 'ibeju' })).toBe(true)
    expect(
      memberMatchesSearch(member({ name: 'Clemento Logistics' }), { query: 'clement' }),
    ).toBe(true)
  })

  it('filters needsMindReview and inMind', () => {
    expect(memberMatchesSearch(member({ needsMindReview: true }), { needsMindReview: true })).toBe(
      true,
    )
    expect(memberMatchesSearch(member({ inMind: true }), { inMind: true })).toBe(true)
    expect(memberMatchesSearch(member({ inMind: false }), { inMind: true })).toBe(false)
  })
})

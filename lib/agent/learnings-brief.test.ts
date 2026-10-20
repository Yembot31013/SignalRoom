import { describe, expect, it } from 'vitest'
import { formatLearningsBlock } from '@/lib/agent/learnings-brief'
import type { Learning } from '@/lib/schemas'

function learning(partial: Partial<Learning> & Pick<Learning, 'id' | 'rule'>): Learning {
  return {
    workspaceId: 'ws_1',
    scope: 'workspace',
    status: 'active',
    kind: 'role',
    title: 'Test',
    source: 'operator',
    createdAt: '2026-10-12T00:00:00.000Z',
    updatedAt: '2026-10-12T00:00:00.000Z',
    ...partial,
  }
}

describe('formatLearningsBlock', () => {
  it('formats a compact override block', () => {
    const text = formatLearningsBlock([
      learning({
        id: 'lrn_1',
        kind: 'role',
        rule: 'Do not pitch software to rider-seekers.',
        doInstead: 'Ask if they got someone and pull the contact.',
      }),
    ])
    expect(text).toMatch(/Operator learnings/i)
    expect(text).toMatch(/Test —/)
    expect(text).toMatch(/rider-seekers/i)
    expect(text).toMatch(/pull the contact/i)
  })
})

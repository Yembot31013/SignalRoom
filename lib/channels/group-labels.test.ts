import { describe, expect, it } from 'vitest'
import { formatGroupMemberLabel } from './group-labels'

describe('formatGroupMemberLabel', () => {
  it('shows busy and positive counts', () => {
    expect(formatGroupMemberLabel({ busy: true })).toBe('Counting members…')
    expect(formatGroupMemberLabel({ memberCount: 12, isAdmin: true })).toBe('12 members · admin')
  })

  it('never falls back to a raw peer id', () => {
    expect(formatGroupMemberLabel({ memberCount: 0 })).toBe('Member count unavailable')
    expect(formatGroupMemberLabel({ memberCount: -1001319830472 })).toBe('Member count unavailable')
    expect(formatGroupMemberLabel({ isAdmin: true })).toBe('Admin · member count unavailable')
  })
})

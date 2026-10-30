import { describe, expect, it } from 'vitest'
import { shouldExcludeChannelRole } from './member-roles'

describe('shouldExcludeChannelRole', () => {
  it('excludes bots and deleted users always', () => {
    expect(shouldExcludeChannelRole({ isBot: true }).exclude).toBe(true)
    expect(shouldExcludeChannelRole({ isDeleted: true }).exclude).toBe(true)
  })

  it('excludes admins when avoidAdmins is on (default)', () => {
    expect(shouldExcludeChannelRole({ isAdmin: true }).exclude).toBe(true)
    expect(shouldExcludeChannelRole({ isAdmin: true }, { avoidAdmins: true }).exclude).toBe(true)
  })

  it('keeps admins when avoidAdmins is false', () => {
    expect(shouldExcludeChannelRole({ isAdmin: true }, { avoidAdmins: false }).exclude).toBe(
      false,
    )
  })

  it('keeps normal members', () => {
    expect(shouldExcludeChannelRole({}).exclude).toBe(false)
    expect(shouldExcludeChannelRole({ isAdmin: false, isBot: false }).exclude).toBe(false)
  })

  it('excludes management-style display names even without isAdmin', () => {
    expect(
      shouldExcludeChannelRole({ displayName: 'Gofernets Management' }).exclude,
    ).toBe(true)
    expect(
      shouldExcludeChannelRole(
        { displayName: 'Gofernets Management' },
        { avoidAdmins: false },
      ).exclude,
    ).toBe(false)
  })

  it('excludes a display name that is just the group / room brand', () => {
    expect(
      shouldExcludeChannelRole(
        { displayName: 'Gofernets' },
        { groupName: 'Gofernets Jobs' },
      ).exclude,
    ).toBe(true)
    expect(
      shouldExcludeChannelRole(
        { displayName: 'Gofernets™' },
        { groupName: 'Gofernets™' },
      ).exclude,
    ).toBe(true)
    expect(
      shouldExcludeChannelRole(
        { displayName: 'Ada Okonkwo' },
        { groupName: 'Gofernets Jobs' },
      ).exclude,
    ).toBe(false)
  })
})

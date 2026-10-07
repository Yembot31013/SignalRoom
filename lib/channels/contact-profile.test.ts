import { describe, expect, it } from 'vitest'
import { safeHttpUrl } from '@/lib/channels/contact-profile'
import { awaitingProfilePicture, needsProfileRefresh } from '@/lib/channels/profile-freshness'

describe('needsProfileRefresh', () => {
  it('refreshes when never synced', () => {
    expect(needsProfileRefresh({})).toBe(true)
  })

  it('keeps a fresh avatar within TTL', () => {
    expect(
      needsProfileRefresh({
        avatarUrl: 'https://cdn.example.com/a.jpg',
        profileSyncedAt: new Date().toISOString(),
      }),
    ).toBe(false)
  })

  it('retries sooner when avatar is still missing', () => {
    const sevenHoursAgo = new Date(Date.now() - 7 * 60 * 60 * 1000).toISOString()
    expect(
      needsProfileRefresh({
        profileSyncedAt: sevenHoursAgo,
      }),
    ).toBe(true)
  })

  it('refreshes after TTL even with an avatar', () => {
    const eightDaysAgo = new Date(Date.now() - 8 * 24 * 60 * 60 * 1000).toISOString()
    expect(
      needsProfileRefresh({
        avatarUrl: 'https://cdn.example.com/a.jpg',
        profileSyncedAt: eightDaysAgo,
      }),
    ).toBe(true)
  })
})

describe('awaitingProfilePicture', () => {
  it('stops waiting once synced without a public picture', () => {
    expect(
      awaitingProfilePicture({
        profileSyncedAt: new Date().toISOString(),
      }),
    ).toBe(false)
  })

  it('keeps waiting until the first sync completes', () => {
    expect(awaitingProfilePicture({})).toBe(true)
  })
})

describe('safeHttpUrl', () => {
  it('accepts http(s) only', () => {
    expect(safeHttpUrl('https://cdn.example.com/a.jpg')).toBe('https://cdn.example.com/a.jpg')
    expect(safeHttpUrl('javascript:alert(1)')).toBeUndefined()
    expect(safeHttpUrl('')).toBeUndefined()
  })
})

describe('PROFILE_PAGE_SIZE', () => {
  it('keeps enrich batches small to avoid Wasender 429s', async () => {
    const { PROFILE_PAGE_SIZE } = await import('@/lib/channels/profile-freshness')
    expect(PROFILE_PAGE_SIZE).toBeLessThanOrEqual(10)
  })
})

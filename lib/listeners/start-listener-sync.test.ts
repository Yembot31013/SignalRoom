import { describe, expect, it } from 'vitest'
import { describeSyncButtonLabel } from '@/lib/listeners/start-listener-sync'

describe('describeSyncButtonLabel', () => {
  it('shows Syncing only while a pass is actually running', () => {
    expect(
      describeSyncButtonLabel({
        syncState: 'ok',
        activelyRunning: true,
        localBusy: false,
      }),
    ).toBe('Syncing…')
    expect(describeSyncButtonLabel({ syncState: 'ok', localBusy: true })).toBe('Syncing…')
  })

  it('prompts continue when backfill is incomplete but idle', () => {
    expect(
      describeSyncButtonLabel({
        syncState: 'ok',
        activelyRunning: false,
        backfillDone: false,
        localBusy: false,
      }),
    ).toBe('Continue sync')
  })

  it('prompts retry after throttle', () => {
    expect(
      describeSyncButtonLabel({ syncState: 'throttled', localBusy: false }),
    ).toBe('Retry sync')
  })

  it('defaults to Sync archive', () => {
    expect(describeSyncButtonLabel({ syncState: 'ok', localBusy: false })).toBe('Sync archive')
    expect(describeSyncButtonLabel({ syncState: null, localBusy: false })).toBe('Sync archive')
  })
})

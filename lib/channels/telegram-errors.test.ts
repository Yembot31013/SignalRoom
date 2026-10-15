import { describe, expect, it } from 'vitest'
import { isTelegramThrottleError } from '@/lib/channels/telegram-errors'

describe('isTelegramThrottleError', () => {
  it('flags real Telegram flood / rate-limit messages', () => {
    expect(isTelegramThrottleError('FLOOD_WAIT_32')).toBe(true)
    expect(isTelegramThrottleError('A wait of 32 seconds is required')).toBe(true)
    expect(isTelegramThrottleError('RATE_LIMIT exceeded')).toBe(true)
    expect(isTelegramThrottleError('AUTH_KEY_UNREGISTERED')).toBe(true)
  })

  it('does not treat Vercel Blob overwrite errors as Telegram rate limits', () => {
    expect(
      isTelegramThrottleError(
        'Vercel Blob: This blob already exists, use `allowOverwrite: true` if you want to overwrite it.',
      ),
    ).toBe(false)
  })
})

import { describe, expect, it } from 'vitest'
import {
  friendlyTelegramLoginError,
  isTelegramPasswordInvalid,
  isTelegramSessionDead,
  telegramRpcCode,
} from './telegram-auth-errors'

describe('telegram-auth-errors', () => {
  it('reads RPC errorMessage codes', () => {
    expect(telegramRpcCode({ errorMessage: 'PASSWORD_HASH_INVALID' })).toBe(
      'PASSWORD_HASH_INVALID',
    )
    expect(telegramRpcCode({ errorMessage: 'FLOOD_WAIT_32' })).toBe('FLOOD_WAIT')
  })

  it('maps password failures to clear copy', () => {
    const message = friendlyTelegramLoginError(
      { errorMessage: 'PASSWORD_HASH_INVALID' },
      '2FA failed',
    )
    expect(message).toMatch(/cloud password/i)
    expect(message).not.toMatch(/PASSWORD_HASH_INVALID/)
    expect(isTelegramPasswordInvalid({ errorMessage: 'PASSWORD_HASH_INVALID' })).toBe(true)
  })

  it('flags dead sessions for restart', () => {
    expect(isTelegramSessionDead({ errorMessage: 'AUTH_KEY_UNREGISTERED' })).toBe(true)
    expect(isTelegramSessionDead({ errorMessage: 'PASSWORD_HASH_INVALID' })).toBe(false)
  })
})

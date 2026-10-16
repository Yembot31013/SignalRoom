import { describe, expect, it } from 'vitest'
import { AppError } from '@/lib/errors'
import {
  friendlyTelegramDmError,
  telegramMsgIdFromHistoryId,
} from '@/lib/channels/telegram-dm'

describe('friendlyTelegramDmError', () => {
  it('maps privacy restrictions clearly (separate from peer resolve)', () => {
    const msg = friendlyTelegramDmError(new Error('USER_PRIVACY_RESTRICTED'))
    expect(msg).toMatch(/privacy/i)
    expect(msg).toMatch(/USER_PRIVACY_RESTRICTED/i)
  })

  it('maps missing input entity as cold-outreach peer resolve (not privacy)', () => {
    const msg =
      'Could not find the input entity for {"userId":"1332050747","className":"PeerUser"}.'
    const friendly = friendlyTelegramDmError(new Error(msg))
    expect(friendly).toMatch(/peer not resolved|cold outreach/i)
    expect(friendly).toMatch(/not a privacy block/i)
    expect(friendly).not.toMatch(/message you first/i)
  })

  it('maps PEER_FLOOD', () => {
    expect(friendlyTelegramDmError(new Error('PEER_FLOOD'))).toMatch(/rate-limiting|PEER_FLOOD/i)
  })

  it('keeps AppError message', () => {
    expect(friendlyTelegramDmError(new AppError('upstream', 'Custom'))).toBe('Custom')
  })
})

describe('telegramMsgIdFromHistoryId', () => {
  it('parses archive history ids', () => {
    expect(telegramMsgIdFromHistoryId('tg_-100123_456789')).toBe(456789)
  })
})

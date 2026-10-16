import { describe, expect, it } from 'vitest'
import {
  classifySendFailure,
  extractSendFailure,
  isRetryableSendFailure,
} from '@/lib/inbox/send-failure'

describe('classifySendFailure', () => {
  it('marks input-entity gaps as retryable + needsPeerWarm', () => {
    const info = classifySendFailure(
      'Could not find the input entity for {"userId":"1332060747","className":"PeerUser"}',
    )
    expect(info.retryable).toBe(true)
    expect(info.needsPeerWarm).toBe(true)
    expect(info.kind).toBe('entity')
    expect(info.actionHint).toMatch(/cold outreach/i)
    expect(info.actionHint).toMatch(/prepare contact/i)
    expect(info.actionHint).toMatch(/not privacy/i)
  })

  it('marks flood as retryable without peer warm', () => {
    const info = classifySendFailure('Telegram is rate-limiting new DMs (PEER_FLOOD).')
    expect(info.retryable).toBe(true)
    expect(info.needsPeerWarm).toBe(false)
    expect(info.kind).toBe('flood')
    expect(info.actionHint).toMatch(/wait/i)
  })

  it('locks privacy / block / deleted accounts', () => {
    expect(isRetryableSendFailure('They only accept DMs from contacts')).toBe(false)
    expect(classifySendFailure('USER_PRIVACY_RESTRICTED').kind).toBe('privacy')
    expect(isRetryableSendFailure('USER_IS_BLOCKED')).toBe(false)
    expect(isRetryableSendFailure('INPUT_USER_DEACTIVATED')).toBe(false)
  })
})

describe('extractSendFailure', () => {
  it('reads the latest system failure note', () => {
    const info = extractSendFailure({
      threadLabel: 'Send failed',
      notes: [
        {
          id: '1',
          author: 'system',
          text: 'First DM failed — nothing was delivered. Could not resolve this Telegram user from the group.',
          time: 't1',
        },
      ],
    })
    expect(info?.retryable).toBe(true)
    expect(info?.needsPeerWarm).toBe(true)
  })

  it('clears needsPeerWarm once access hash is cached', () => {
    const info = extractSendFailure({
      threadLabel: 'Send failed',
      telegramAccessHash: '1234567890',
      notes: [
        {
          id: '1',
          author: 'system',
          text: 'First DM failed — nothing was delivered. Could not find the input entity.',
          time: 't1',
        },
      ],
    })
    expect(info?.needsPeerWarm).toBe(false)
    expect(info?.actionHint).toMatch(/prepared/i)
  })

  it('marks privacy failures as not retryable', () => {
    const info = extractSendFailure({
      threadLabel: 'Send failed',
      notes: [
        {
          id: '1',
          author: 'system',
          text: 'First DM failed — nothing was delivered. They only accept DMs from contacts. Ask them to message you first.',
          time: 't1',
        },
      ],
    })
    expect(info?.retryable).toBe(false)
    expect(info?.actionHint).toMatch(/locked/i)
  })

  it('falls back when only the label is set', () => {
    const info = extractSendFailure({ threadLabel: 'Send failed', notes: [] })
    expect(info?.retryable).toBe(true)
    expect(info?.message).toMatch(/failed/i)
  })

  it('returns null when there is no failure', () => {
    expect(
      extractSendFailure({
        threadLabel: 'Sent',
        notes: [{ id: '1', author: 'system', text: 'Approved', time: 't1' }],
      }),
    ).toBeNull()
  })

  it('ignores historical failure notes once the label cleared', () => {
    expect(
      extractSendFailure({
        threadLabel: 'Reply scheduled',
        notes: [
          {
            id: '2',
            author: 'system',
            text: 'Reply send-now queued',
            time: 't2',
          },
          {
            id: '1',
            author: 'system',
            text: 'First DM failed — nothing was delivered. USER_PRIVACY_RESTRICTED',
            time: 't1',
          },
        ],
      }),
    ).toBeNull()
  })
})

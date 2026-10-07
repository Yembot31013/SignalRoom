import { describe, expect, it } from 'vitest'
import { deriveInboxStatus } from '@/lib/channels/inbox-status'

describe('deriveInboxStatus', () => {
  it('marks sent when only agent messages exist', () => {
    expect(
      deriveInboxStatus([{ id: '1', sender: 'agent', text: 'hi', time: 't' }]),
    ).toBe('sent')
  })

  it('marks needs-reply when lead spoke last', () => {
    expect(
      deriveInboxStatus([
        { id: '1', sender: 'agent', text: 'hi', time: 't1' },
        { id: '2', sender: 'lead', text: 'yo', time: 't2' },
      ]),
    ).toBe('needs-reply')
  })

  it('marks got-reply when we spoke last after a lead reply', () => {
    expect(
      deriveInboxStatus([
        { id: '1', sender: 'agent', text: 'hi', time: 't1' },
        { id: '2', sender: 'lead', text: 'yo', time: 't2' },
        { id: '3', sender: 'agent', text: 'ok', time: 't3' },
      ]),
    ).toBe('got-reply')
  })
})

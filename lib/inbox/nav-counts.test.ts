import { describe, expect, it } from 'vitest'
import {
  countInboxAttention,
  countQueuedOutbound,
  isInboxAttentionLead,
} from '@/lib/inbox/nav-counts'

describe('inbox nav counts', () => {
  it('counts only unread needs-reply with a lead message', () => {
    expect(
      isInboxAttentionLead({
        inboxStatus: 'needs-reply',
        unread: true,
        messages: [{ sender: 'lead', text: 'hi', time: 't', id: '1' } as never],
      }),
    ).toBe(true)

    expect(
      isInboxAttentionLead({
        inboxStatus: 'sent',
        unread: true,
        messages: [{ sender: 'system', text: 'hi', time: 't', id: '1' } as never],
      }),
    ).toBe(false)

    expect(
      isInboxAttentionLead({
        inboxStatus: 'got-reply',
        unread: true,
        messages: [
          { sender: 'lead', text: 'hi', time: 't', id: '1' } as never,
          { sender: 'agent', text: 'yo', time: 't2', id: '2' } as never,
        ],
      }),
    ).toBe(false)

    expect(
      isInboxAttentionLead({
        inboxStatus: 'needs-reply',
        unread: true,
        messages: [],
      }),
    ).toBe(false)

    expect(
      countInboxAttention([
        {
          inboxStatus: 'needs-reply',
          unread: true,
          messages: [{ sender: 'lead', text: 'hi', time: 't', id: '1' } as never],
        },
        {
          inboxStatus: 'needs-reply',
          unread: false,
          messages: [{ sender: 'lead', text: 'hi', time: 't', id: '1' } as never],
        },
      ]),
    ).toBe(1)
  })

  it('counts queued outbound statuses', () => {
    expect(
      countQueuedOutbound([
        { status: 'queued' },
        { status: 'deferred' },
        { status: 'sending' },
        { status: 'sent' },
        { status: 'failed' },
      ]),
    ).toBe(3)
  })
})

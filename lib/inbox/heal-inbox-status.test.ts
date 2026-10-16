import { describe, expect, it } from 'vitest'
import { withHealedInboxStatus } from '@/lib/inbox/heal-inbox-status'
import type { Lead } from '@/lib/schemas'

function lead(partial: Partial<Lead> = {}): Lead {
  const base: Lead = {
    id: 'lead_1',
    workspaceId: 'ws_1',
    listenerId: 'lsn_1',
    name: 'Gidiswift',
    role: '',
    company: '',
    bio: '',
    source: 'whatsapp',
    listenerName: 'Jobs',
    channel: 'whatsapp',
    phone: '2348109200959',
    handle: '2348109200959',
    inboxStatus: 'sent',
    threadLabel: 'Interested',
    flaggedAsHot: false,
    preview: 'hi',
    timestamp: '2026-10-12T12:15:00.000Z',
    unread: false,
    starred: false,
    intentScore: 80,
    dealEstimate: '',
    signalQuote: '',
    signalContext: '',
    reasons: [],
    currentDraft: '',
    leadApproval: 'approved',
    messages: [],
    notes: [],
  }
  return {
    ...base,
    ...partial,
    leadApproval: partial.leadApproval ?? base.leadApproval,
    messages: partial.messages ?? base.messages,
    notes: partial.notes ?? base.notes,
    reasons: partial.reasons ?? base.reasons,
  }
}

describe('withHealedInboxStatus', () => {
  it('moves replied threads out of sent after our follow-up', () => {
    const next = withHealedInboxStatus(
      lead({
        inboxStatus: 'sent',
        messages: [
          { id: '1', sender: 'agent', text: 'first', time: 't1' },
          { id: '2', sender: 'lead', text: "Yes, we're into logistics", time: 't2' },
          { id: '3', sender: 'agent', text: 'Great! more…', time: 't3' },
        ],
      }),
    )
    expect(next.inboxStatus).toBe('got-reply')
  })

  it('leaves honest rows untouched', () => {
    const row = lead({
      inboxStatus: 'got-reply',
      messages: [
        { id: '1', sender: 'agent', text: 'first', time: 't1' },
        { id: '2', sender: 'lead', text: 'ok', time: 't2' },
        { id: '3', sender: 'agent', text: 'thanks', time: 't3' },
      ],
    })
    expect(withHealedInboxStatus(row)).toBe(row)
  })

  it('keeps empty reply-lane send failures under Needs reply', () => {
    const row = lead({
      inboxStatus: 'needs-reply',
      threadLabel: 'Send failed',
      messages: [],
      notes: [
        {
          id: 'n1',
          author: 'system',
          text: 'Follow-up failed — nothing was delivered. PEER_FLOOD',
          time: 't1',
        },
      ],
    })
    expect(withHealedInboxStatus(row).inboxStatus).toBe('needs-reply')
  })

  it('moves empty First DM failures back under Sent', () => {
    const next = withHealedInboxStatus(
      lead({
        inboxStatus: 'needs-reply',
        threadLabel: 'Needs reply',
        messages: [],
        notes: [
          {
            id: 'n1',
            author: 'system',
            text: 'First DM failed — nothing was delivered. Could not find the input entity.',
            time: 't1',
          },
        ],
      }),
    )
    expect(next.inboxStatus).toBe('sent')
    expect(next.threadLabel).toBe('Send failed')
  })
})

import { describe, expect, it } from 'vitest'
import { shouldStopOutreach } from '@/lib/inbox/stop-outreach'
import type { Lead } from '@/lib/schemas'

function lead(partial: Partial<Lead> = {}): Lead {
  return {
    id: 'lead_1',
    workspaceId: 'ws',
    listenerId: 'lsn',
    name: 'Mrs. O',
    role: '',
    company: '',
    bio: '',
    source: 'group',
    listenerName: 'Jobs',
    channel: 'whatsapp',
    phone: '234801',
    handle: '234801',
    inboxStatus: 'needs-reply',
    threadLabel: 'Hot',
    flaggedAsHot: true,
    preview: 'hi',
    timestamp: '2026-10-29T00:00:00.000Z',
    unread: true,
    starred: false,
    intentScore: 50,
    dealEstimate: '',
    signalQuote: '',
    signalContext: '',
    reasons: [],
    currentDraft: '',
    leadApproval: 'approved',
    messages: [],
    notes: [],
    ...partial,
  }
}

describe('shouldStopOutreach', () => {
  it('stops when the label is Not interested or Wrong number', () => {
    expect(shouldStopOutreach(lead({ threadLabel: 'Not interested' }))).toBe(true)
    expect(shouldStopOutreach(lead({ threadLabel: 'Wrong number' }))).toBe(true)
    expect(shouldStopOutreach(lead({ threadLabel: 'Hot' }))).toBe(false)
  })

  it('stops when the latest inbound is a clear decline even if the label lags', () => {
    expect(
      shouldStopOutreach(
        lead({
          threadLabel: 'Hot',
          messages: [
            {
              id: 'm1',
              sender: 'lead',
              text: "Please I'm not interested",
              time: '2026-10-29T18:00:00.000Z',
            },
          ],
        }),
      ),
    ).toBe(true)
  })
})

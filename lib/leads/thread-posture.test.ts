import { describe, expect, it } from 'vitest'
import { leadOwnsThread } from '@/lib/leads/thread-posture'
import type { Lead } from '@/lib/schemas'

function lead(partial: Partial<Lead> = {}): Lead {
  return {
    id: 'lead_1',
    workspaceId: 'ws',
    listenerId: 'lsn',
    name: 'Clemento Logistics Service',
    role: '',
    company: 'Clemento',
    bio: '',
    source: 'group',
    listenerName: 'Jobs',
    channel: 'whatsapp',
    phone: '',
    handle: '124210756243605',
    inboxStatus: 'needs-reply',
    threadLabel: 'Needs reply',
    flaggedAsHot: false,
    preview: '',
    timestamp: '2026-10-22T08:00:00.000Z',
    unread: false,
    starred: false,
    intentScore: 40,
    dealEstimate: '',
    signalQuote: '',
    signalContext: '',
    reasons: [],
    currentDraft: '',
    leadApproval: 'pending',
    messages: [],
    notes: [],
    ...partial,
  }
}

describe('leadOwnsThread', () => {
  it('treats a pending proposal with no messages as not yet a thread', () => {
    expect(leadOwnsThread(lead())).toBe(false)
  })

  it('treats an approved or replied lead as a live thread', () => {
    expect(leadOwnsThread(lead({ leadApproval: 'approved' }))).toBe(true)
    expect(
      leadOwnsThread(
        lead({
          messages: [
            {
              id: 'm1',
              sender: 'lead',
              text: 'Send details',
              time: '2026-10-22T08:00:00.000Z',
            },
          ],
        }),
      ),
    ).toBe(true)
    expect(leadOwnsThread(lead({ inboxStatus: 'got-reply' }))).toBe(true)
  })
})

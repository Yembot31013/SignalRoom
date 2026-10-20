import { describe, expect, it } from 'vitest'
import { composerDraftFromLead, replyWantsBookingLink } from '@/lib/inbox/composer-draft'
import type { Lead } from '@/lib/schemas'

function lead(partial: Partial<Lead> = {}): Lead {
  return {
    id: 'lead_1',
    workspaceId: 'ws',
    listenerId: 'lsn',
    name: 'Ada',
    role: '',
    company: '',
    bio: '',
    source: 'group',
    listenerName: 'Jobs',
    channel: 'whatsapp',
    phone: '234801',
    handle: '234801',
    inboxStatus: 'sent',
    threadLabel: 'Sent',
    flaggedAsHot: false,
    preview: 'hi',
    timestamp: '2026-01-01T00:00:00.000Z',
    unread: false,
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

describe('composerDraftFromLead', () => {
  it('hides a draft that already matches the last agent outbound', () => {
    const body =
      'Thanks for clarifying! Since you also handle deliveries, book here: https://calendar.app.google/x'
    expect(
      composerDraftFromLead(
        lead({
          currentDraft: body,
          messages: [
            { id: '1', sender: 'lead', text: 'Yes, we also handle deliveries as well.', time: 't1' },
            { id: '2', sender: 'agent', text: body, time: 't2' },
          ],
        }),
      ),
    ).toBe('')
  })

  it('keeps a fresh queued reply that is not the last outbound', () => {
    expect(
      composerDraftFromLead(
        lead({
          autoReply: {
            scheduledAt: '2026-10-20T12:00:00.000Z',
            draft: 'I can send a short ~2 min pitch video if useful.',
          },
          messages: [
            { id: '1', sender: 'agent', text: 'Earlier first DM', time: 't1' },
            { id: '2', sender: 'lead', text: 'Yes, we also handle deliveries as well.', time: 't2' },
          ],
        }),
      ),
    ).toMatch(/pitch video/i)
  })
})

describe('replyWantsBookingLink', () => {
  it('requires a clear call/meeting ask', () => {
    expect(replyWantsBookingLink('Yes, we also handle deliveries as well.')).toBe(false)
    expect(replyWantsBookingLink('tell me more')).toBe(false)
    expect(replyWantsBookingLink('Can we book a quick call next week?')).toBe(true)
    expect(replyWantsBookingLink('Happy to schedule a demo')).toBe(true)
  })
})

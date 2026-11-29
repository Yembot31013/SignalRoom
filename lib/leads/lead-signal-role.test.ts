import { describe, expect, it } from 'vitest'
import { followUpOffersPitch, leadSignalRole, looksLikeShipperRequest } from '@/lib/leads/lead-signal-role'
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
    preview: '',
    timestamp: '2026-10-01T00:00:00.000Z',
    unread: false,
    starred: false,
    intentScore: 40,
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

describe('leadSignalRole', () => {
  it('prefers the stored role', () => {
    expect(
      leadSignalRole(
        lead({
          signalRole: 'fleet',
          signalQuote: 'Mile 2 to Epe. Any rider please Dm',
        }),
      ),
    ).toBe('provider')
  })

  it('reads a labeled outreach direction when the role was never stored', () => {
    expect(
      leadSignalRole(
        lead({
          outreachDirection: 'Ada · requester · ask if they got a rider',
          signalQuote: 'we cover lekki',
        }),
      ),
    ).toBe('requester')
  })

  it('does not infer role from a bare quote alone', () => {
    expect(
      leadSignalRole(
        lead({
          name: 'Chioma',
          signalQuote: 'Mile 2 to Epe. Any rider please Dm',
        }),
      ),
    ).toBeUndefined()
  })

  it('does not invent a role for a weak quote', () => {
    expect(leadSignalRole(lead({ signalQuote: 'untracked refill orders' }))).toBeUndefined()
  })
})

describe('followUpOffersPitch', () => {
  it('catches the quiet video bump', () => {
    expect(
      followUpOffersPitch(
        'Hi Ada, quick bump. I can still send a short ~2 min pitch video if helpful.',
      ),
    ).toBe(true)
    expect(followUpOffersPitch('Did you get a rider yet? If yes, their number is enough.')).toBe(
      false,
    )
  })
})

describe('looksLikeShipperRequest', () => {
  it('flags obvious rider/courier request phrasing even when role is unlabeled', () => {
    expect(
      looksLikeShipperRequest(
        lead({
          signalQuote: 'Mile 2 to Epe. Any rider please Dm',
        }),
      ),
    ).toBe(true)
    expect(
      looksLikeShipperRequest(
        lead({
          outreachDirection: 'Need delivery from Yaba to Lekki today',
        }),
      ),
    ).toBe(true)
    expect(
      looksLikeShipperRequest(
        lead({
          signalQuote: 'We run hiring for support staff',
        }),
      ),
    ).toBe(false)
    expect(
      looksLikeShipperRequest(
        lead({
          signalQuote: 'Moving from our vendor to your platform next month',
        }),
      ),
    ).toBe(false)
  })
})

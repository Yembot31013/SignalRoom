import { describe, expect, it } from 'vitest'
import {
  buildFollowUpDraft,
  isQuietForFollowUp,
  lastOutboundAt,
  leadHasInboundReply,
} from '@/lib/schedule/quiet-followups'
import type { Lead } from '@/lib/schemas'

function lead(partial: Partial<Lead> = {}): Lead {
  return {
    id: 'lead_1',
    workspaceId: 'ws',
    listenerId: 'lsn',
    name: 'Eze Echesi',
    role: '',
    company: 'Fleet',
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
    timestamp: '2026-10-01T00:00:00.000Z',
    unread: false,
    starred: false,
    intentScore: 50,
    dealEstimate: '',
    signalQuote: 'untracked refill orders',
    signalContext: '',
    reasons: [],
    currentDraft: 'Hello',
    leadApproval: 'approved',
    messages: [
      {
        id: 'm1',
        sender: 'agent',
        text: 'Hi Eze, saw your note…',
        time: '2026-10-01T10:00:00.000Z',
        status: 'sent',
      },
    ],
    notes: [],
    followUpCount: 0,
    ...partial,
  }
}

describe('quiet follow-ups', () => {
  it('detects quiet approved threads after N days', () => {
    const row = lead()
    expect(
      isQuietForFollowUp(row, {
        quietDays: 5,
        maxFollowUps: 2,
        now: new Date('2026-10-07T12:00:00.000Z'),
      }),
    ).toBe(true)
  })

  it('skips when the lead already replied', () => {
    const row = lead({
      inboxStatus: 'needs-reply',
      messages: [
        {
          id: 'm1',
          sender: 'agent',
          text: 'Hi',
          time: '2026-10-01T10:00:00.000Z',
        },
        {
          id: 'm2',
          sender: 'lead',
          text: 'I will check it out',
          time: '2026-10-05T10:00:00.000Z',
        },
      ],
    })
    expect(leadHasInboundReply(row)).toBe(true)
    expect(
      isQuietForFollowUp(row, {
        quietDays: 5,
        maxFollowUps: 2,
        now: new Date('2026-10-12T12:00:00.000Z'),
      }),
    ).toBe(false)
  })

  it('respects max follow-ups', () => {
    expect(
      isQuietForFollowUp(lead({ followUpCount: 2 }), {
        quietDays: 5,
        maxFollowUps: 2,
        now: new Date('2026-10-20T12:00:00.000Z'),
      }),
    ).toBe(false)
  })

  it('builds a short natural follow-up without calendar', () => {
    const draft = buildFollowUpDraft(lead())
    expect(draft.toLowerCase()).toMatch(/bump|follow|yes or no|close this out|pass|nudge|quiet/)
    expect(draft).not.toMatch(/https?:\/\//)
    expect(draft).not.toMatch(/\u2014|--/)
    expect(lastOutboundAt(lead())).toBe(Date.parse('2026-10-01T10:00:00.000Z'))
  })

  it('asks a shipper for the rider contact instead of the pitch video', () => {
    const draft = buildFollowUpDraft(
      lead({
        name: 'Chioma',
        signalRole: 'shipper',
        signalQuote: 'Mile 2 to Epe. Any rider please Dm',
      }),
      'Kilo is fleet dispatch software',
      { softAsset: 'a short ~2 min pitch video' },
    )
    expect(draft.toLowerCase()).toMatch(/rider|number|contact/)
    expect(draft.toLowerCase()).not.toMatch(/pitch video|clip|software|dispatch/)
  })

  it('can offer a pitch video on quiet follow-up as a soft nudge', () => {
    const draft = buildFollowUpDraft(lead(), undefined, {
      softAsset: 'a short ~2 min pitch video',
    })
    expect(draft.toLowerCase()).toMatch(/bump|earlier note/)
    expect(draft.toLowerCase()).toMatch(/pitch video|soft nudge|clearer|send|drop|pass|close/)
    expect(draft).not.toMatch(/https?:\/\//)
  })

  it('never cites WhatsApp media stubs as the follow-up pain', () => {
    const draft = buildFollowUpDraft(
      lead({ signalQuote: '<Media omitted>', preview: '<Media omitted>' }),
    )
    expect(draft.toLowerCase()).not.toContain('media omitted')
    expect(draft.toLowerCase()).toMatch(/bump|earlier note|yes or no|close this out|pass/)
  })
})

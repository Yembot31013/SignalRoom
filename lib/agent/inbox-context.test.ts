import { describe, expect, it } from 'vitest'
import { buildInboxThreadContext } from '@/lib/agent/inbox-context'
import type { Lead } from '@/lib/schemas'

function lead(partial: Partial<Lead> = {}): Lead {
  return {
    id: 'lead_1',
    workspaceId: 'ws',
    listenerId: 'lsn',
    name: 'Ada',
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
    timestamp: '2026-01-01T00:00:00.000Z',
    unread: false,
    starred: false,
    intentScore: 50,
    dealEstimate: '',
    signalQuote: 'need logistics',
    signalContext: '',
    reasons: [],
    currentDraft: 'Hello',
    leadApproval: 'approved',
    messages: [],
    notes: [],
    ...partial,
  }
}

describe('buildInboxThreadContext', () => {
  it('includes strategy notes from the listener agent', () => {
    const text = buildInboxThreadContext(
      lead({ strategyNotes: '[t] Push booking link gently.' }),
    )
    expect(text).toMatch(/Push booking link/i)
    expect(text).toMatch(/Outreach direction|Strategy notes/i)
  })

  it('includes operator internal notes for drafting and forbids sending them', () => {
    const text = buildInboxThreadContext(
      lead({
        notes: [
          {
            id: 'note_1',
            author: 'You',
            text: 'Mention Abuja fleet capacity, not their courier pitch.',
            time: '2026-10-12T10:00:00.000Z',
          },
        ],
      }),
    )
    expect(text).toMatch(/Internal notes/i)
    expect(text).toMatch(/Abuja fleet capacity/i)
    expect(text).toMatch(/never paste them into the outbound draft/i)
  })

  it('wires channel voice + cadence for follow-ups and booking timing', () => {
    const text = buildInboxThreadContext(lead(), {
      docs: {
        commercial: { calendarLink: { value: 'https://cal.example/demo', source: 'user' } },
      } as never,
    })
    expect(text).toMatch(/WhatsApp 1:1 voice/i)
    expect(text).toMatch(/follow-up/i)
    expect(text).toContain('https://cal.example/demo')
  })

  it('includes outreach video brief lines when docs have uploads', () => {
    const text = buildInboxThreadContext(lead(), {
      docs: {
        commercial: { calendarLink: { value: '', source: 'user' } },
        media: {
          videos: {
            pitch: {
              url: 'https://blob.example/pitch.mp4',
              description: 'Cold pitch.',
              whenToUse: 'After they ask what you do.',
            },
            productExplainer: { description: '', whenToUse: '' },
            howItWorks: { description: '', whenToUse: '' },
            socialProof: { description: '', whenToUse: '' },
            objectionHandler: { description: '', whenToUse: '' },
          },
          customVideos: [],
        },
      } as never,
    })
    expect(text).toMatch(/Outreach videos/i)
    expect(text).toContain('https://blob.example/pitch.mp4')
    expect(text).toMatch(/before booking|quiet follow-ups/i)
    expect(text).toMatch(/never as the first cold DM/i)
    expect(text).toMatch(/\[Video\]|do not ask if they want it/i)
    expect(text).toMatch(/\[Video\]/)
    expect(text).toMatch(/caption required|short caption/i)
  })

  it('defines reply rules by thread label without brand shorthand', () => {
    const text = buildInboxThreadContext(
      lead({ threadLabel: 'Hot', flaggedAsHot: true, role: 'Ops', company: 'Fleet Co' }),
    )
    expect(text).toMatch(/Thread label: Hot/i)
    expect(text).toMatch(/Reply rules for THIS thread/i)
    expect(text).toMatch(/Hot: answer their question/i)
    expect(text).toMatch(/soft CTA/i)
    expect(text).not.toMatch(/explee/i)
    expect(text).toContain('Ops')
    expect(text).toContain('Fleet Co')
  })

  it('keeps the pitch video off a shipper thread', () => {
    const text = buildInboxThreadContext(
      lead({
        signalRole: 'shipper',
        signalQuote: 'Mile 2 to Epe. Any rider please Dm',
      }),
      {
        docs: {
          commercial: { calendarLink: { value: '', source: 'user' } },
          media: {
            videos: {
              pitch: {
                url: 'https://blob.example/pitch.mp4',
                description: 'Cold pitch.',
                whenToUse: 'Quiet follow-up.',
              },
              productExplainer: { description: '', whenToUse: '' },
              howItWorks: { description: '', whenToUse: '' },
              socialProof: { description: '', whenToUse: '' },
              objectionHandler: { description: '', whenToUse: '' },
            },
            customVideos: [],
          },
        } as never,
      },
    )
    expect(text).toMatch(/shipper/i)
    expect(text).toMatch(/number|contact/i)
    expect(text).not.toContain('https://blob.example/pitch.mp4')
    expect(text.toLowerCase()).not.toMatch(/offer that short clip/)
  })

  it('mentions thanking shared contacts and deduping schedule/sent', () => {
    const text = buildInboxThreadContext(lead())
    expect(text).toMatch(/thank them/i)
    expect(text).toMatch(/resolveContact|openReferralLead/)
    expect(text).toMatch(/scheduled\/sent|already scheduled/i)
  })
})

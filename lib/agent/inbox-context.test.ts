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

  it('after the pitch video, the next reply books a session instead of another clip', () => {
    const text = buildInboxThreadContext(
      lead({
        messages: [
          {
            id: 'vid',
            sender: 'agent',
            text: 'Here it is.',
            time: '2026-10-26T16:53:00.000Z',
            mediaKind: 'video',
            mediaUrl: 'https://blob.example/pitch.mp4',
          },
          {
            id: 'ask',
            sender: 'lead',
            text: 'How did it work',
            time: '2026-10-26T17:28:00.000Z',
          },
        ],
      }),
      {
        docs: {
          commercial: {
            calendarLink: { value: 'https://calendar.app.google/PuYvRHbrtadj3ihc6', source: 'user' },
          },
          media: {
            videos: {
              pitch: {
                url: 'https://blob.example/pitch.mp4',
                description:
                  'Five traps. The clip asks them to reply interested for full details.',
                whenToUse: 'After a reply.',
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
    expect(text).toMatch(/book a session/i)
    expect(text).toContain('https://calendar.app.google/PuYvRHbrtadj3ihc6')
    expect(text).toMatch(/What the clip already said/i)
    expect(text).toMatch(/five traps/i)
    expect(text).toMatch(/do not paste the script/i)
    expect(text).not.toMatch(/the next message starts with `\[Video\]`/)
  })

  it('tells the drafter to answer who-is-this as a representative and to stop a loop', () => {
    const identity = buildInboxThreadContext(
      lead({
        messages: [
          {
            id: 'm1',
            sender: 'lead',
            text: 'Who is this?',
            time: '2026-10-26T16:30:00.000Z',
          },
        ],
      }),
    )
    expect(identity).toMatch(/representative of the company/i)
    expect(identity).toMatch(/do not say you are an ai/i)

    const stalled = buildInboxThreadContext(
      lead({
        messages: [
          {
            id: 'a1',
            sender: 'agent',
            text: 'I can send a short video. Would you like me to send it?',
            time: '2026-10-26T16:10:00.000Z',
          },
          { id: 'l1', sender: 'lead', text: 'Hello', time: '2026-10-26T16:12:00.000Z' },
          {
            id: 'a2',
            sender: 'agent',
            text: 'I can send a quick video. Would that be helpful?',
            time: '2026-10-26T16:14:00.000Z',
          },
          { id: 'l2', sender: 'lead', text: 'Hello', time: '2026-10-26T16:16:00.000Z' },
        ],
      }),
    )
    expect(stalled).toMatch(/circling with no new information/i)
    expect(stalled).not.toMatch(/the next message starts with `\[Video\]`/)
  })

  it('tells the drafter when a message was deleted on WhatsApp', () => {
    const text = buildInboxThreadContext(
      lead({
        messages: [
          {
            id: 'm1',
            sender: 'agent',
            text: 'Got it, I can send a quick video. Would that be helpful?',
            time: '2026-10-26T16:30:00.000Z',
            deletedAt: '2026-10-26T16:40:00.000Z',
          },
        ],
      }),
    )
    expect(text).toMatch(/Deleted on WhatsApp/i)
    expect(text).toMatch(/do not repeat/i)
    expect(text).toMatch(/quick video/i)
  })

  it('mentions thanking shared contacts and deduping schedule/sent', () => {
    const text = buildInboxThreadContext(lead())
    expect(text).toMatch(/thank them/i)
    expect(text).toMatch(/resolveContact|openReferralLead/)
    expect(text).toMatch(/scheduled\/sent|already scheduled/i)
  })
})

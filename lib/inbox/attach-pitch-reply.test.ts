import { describe, expect, it } from 'vitest'
import {
  clipWithholdsDetails,
  finalizeSessionReply,
  pitchDeliveryDraft,
  replyShouldAttachPitch,
  replyShouldOfferSession,
  sessionReplyDraft,
} from '@/lib/inbox/attach-pitch-reply'
import type { Lead } from '@/lib/schemas'

function lead(partial: Partial<Lead> = {}): Lead {
  return {
    id: 'lead_1',
    workspaceId: 'ws',
    listenerId: 'lsn',
    name: 'Mrs. O',
    role: '',
    company: 'Gofernets Jobs',
    bio: '',
    source: 'group',
    listenerName: 'Jobs',
    channel: 'whatsapp',
    phone: '234801',
    handle: '234801',
    inboxStatus: 'needs-reply',
    threadLabel: 'Interested',
    flaggedAsHot: false,
    preview: 'Hello',
    timestamp: '2026-10-26T16:22:00.000Z',
    unread: false,
    starred: false,
    intentScore: 60,
    dealEstimate: '',
    signalQuote: 'hiring riders',
    signalContext: '',
    reasons: ['fleet'],
    currentDraft: '',
    leadApproval: 'approved',
    messages: [
      {
        id: 'm1',
        sender: 'agent',
        text: 'Still useful on your side?',
        time: '2026-10-26T16:19:00.000Z',
      },
      { id: 'm2', sender: 'lead', text: 'Hello', time: '2026-10-26T16:22:00.000Z' },
    ],
    notes: [],
    ...partial,
  }
}

describe('replyShouldAttachPitch', () => {
  it('does not attach when they asked who this is or the chat is circling', () => {
    expect(
      replyShouldAttachPitch(
        lead({
          messages: [
            ...lead().messages,
            { id: 'm3', sender: 'lead', text: 'Who is this?', time: '2026-10-26T16:23:00.000Z' },
          ],
        }),
        true,
      ),
    ).toBe(false)
    expect(
      replyShouldAttachPitch(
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
        true,
      ),
    ).toBe(false)
  })

  it('attaches after any real reply when the file has not gone out', () => {
    expect(replyShouldAttachPitch(lead(), true)).toBe(true)
    expect(pitchDeliveryDraft('Mrs. O')).toMatch(/^\[Video\] /)
    expect(pitchDeliveryDraft('Mrs. O').toLowerCase()).not.toMatch(/would that be helpful|like me to send/)
  })

  it('does not attach for a shipper, a hard no, a pause, or a video already on the thread', () => {
    expect(replyShouldAttachPitch(lead({ signalRole: 'shipper' }), true)).toBe(false)
    expect(
      replyShouldAttachPitch(lead({ signalRole: undefined, signalQuote: 'Any rider to Ajah?' }), true),
    ).toBe(false)
    expect(replyShouldAttachPitch(lead(), false)).toBe(false)
    expect(replyShouldAttachPitch(lead({ outreachPaused: true }), true)).toBe(false)
    expect(
      replyShouldAttachPitch(
        lead({
          messages: [
            ...lead().messages,
            {
              id: 'm3',
              sender: 'lead',
              text: 'Not interested',
              time: '2026-10-26T16:30:00.000Z',
            },
          ],
        }),
        true,
      ),
    ).toBe(false)
    expect(
      replyShouldAttachPitch(
        lead({
          messages: [
            ...lead().messages,
            {
              id: 'm3',
              sender: 'agent',
              text: 'short look',
              time: '2026-10-26T16:26:00.000Z',
              mediaKind: 'video',
              mediaUrl: 'https://blob.example/pitch.mp4',
            },
          ],
        }),
        true,
      ),
    ).toBe(false)
  })
})

describe('session after the pitch video', () => {
  const booking = 'https://calendar.app.google/PuYvRHbrtadj3ihc6'

  function afterVideo(latest = 'How did it work'): ReturnType<typeof lead> {
    return lead({
      messages: [
        ...lead().messages,
        {
          id: 'vid',
          sender: 'agent',
          text: 'Here it is. About 90 seconds.',
          time: '2026-10-26T16:53:00.000Z',
          mediaKind: 'video',
          mediaUrl: 'https://blob.example/pitch.mp4',
        },
        { id: 'ask', sender: 'lead', text: latest, time: '2026-10-26T17:28:00.000Z' },
      ],
    })
  }

  it('offers a session instead of another video once the clip is on the thread', () => {
    const row = afterVideo()
    expect(replyShouldAttachPitch(row, true)).toBe(false)
    expect(replyShouldOfferSession(row, true)).toBe(true)
    expect(replyShouldOfferSession(row, false)).toBe(false)
    expect(replyShouldOfferSession(lead(), true)).toBe(false)
    expect(replyShouldOfferSession(afterVideo('Not interested'), true)).toBe(false)
    const pitchNote =
      '83-second fleet pitch. Five traps. The clip asks them to reply "interested" for full details.'
    expect(clipWithholdsDetails(pitchNote)).toBe(true)
    const draft = sessionReplyDraft('Mrs. O', booking, pitchNote)
    expect(draft).toContain(booking)
    expect(draft).toMatch(/leaves the full details open/i)
    expect(draft.toLowerCase()).not.toMatch(/short version of how it works/)
    expect(draft).not.toMatch(/\[Video\]/i)
    expect(
      sessionReplyDraft('Ada', booking, 'A how it works walkthrough of the product.'),
    ).toMatch(/short version of how it works/i)
    expect(finalizeSessionReply("[Video] Here's a quick video showing how it works.", 'Mrs. O', booking, pitchNote)).toBe(
      draft,
    )
  })
})

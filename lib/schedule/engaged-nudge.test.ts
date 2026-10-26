import { describe, expect, it } from 'vitest'
import {
  buildEngagedNudgeDraft,
  diagnoseEngagedStall,
  lastRealMessage,
} from '@/lib/schedule/engaged-nudge'
import type { Lead } from '@/lib/schemas'

function lead(partial: Partial<Lead> = {}): Lead {
  return {
    id: 'lead_1',
    workspaceId: 'ws',
    listenerId: 'lsn',
    name: 'Mrs O',
    role: '',
    company: 'ADL Express',
    bio: '',
    source: 'group',
    listenerName: 'Jobs',
    channel: 'whatsapp',
    phone: '2349097679797',
    handle: '2349097679797',
    inboxStatus: 'got-reply',
    threadLabel: 'Got reply',
    flaggedAsHot: false,
    preview: 'thanks',
    timestamp: '2026-10-21T12:56:00.000Z',
    unread: false,
    starred: false,
    intentScore: 40,
    dealEstimate: '',
    signalQuote: '',
    signalContext: '',
    reasons: [],
    currentDraft: '',
    leadApproval: 'approved',
    messages: [
      {
        id: 'in',
        sender: 'lead',
        text: 'I have connected you with our team.',
        time: '2026-10-20T12:10:00.000Z',
      },
      {
        id: 'out',
        sender: 'agent',
        text: 'Would your team be open to a quick chat?',
        time: '2026-10-21T12:56:00.000Z',
        status: 'read',
      },
    ],
    notes: [],
    engagedNudgeCount: 0,
    ...partial,
  }
}

const opts = {
  daysAfterRead: 1,
  daysIfUnread: 3,
  maxNudges: 2,
  now: new Date('2026-10-23T12:56:00.000Z'),
}

describe('engaged stall nudge', () => {
  it('nudges when they replied, our last message is read, and the wait has passed', () => {
    const row = lead()
    expect(lastRealMessage(row)?.id).toBe('out')
    expect(diagnoseEngagedStall(row, opts)).toMatchObject({ ok: true })
  })

  it('waits a day after a read receipt', () => {
    expect(
      diagnoseEngagedStall(lead(), {
        ...opts,
        now: new Date('2026-10-21T18:00:00.000Z'),
      }),
    ).toMatchObject({ ok: false, reason: 'still_waiting' })
  })

  it('waits longer when there is no read receipt', () => {
    const row = lead({
      messages: [
        lead().messages[0]!,
        { ...lead().messages[1]!, status: 'delivered' },
      ],
    })
    expect(
      diagnoseEngagedStall(row, {
        ...opts,
        now: new Date('2026-10-23T12:56:00.000Z'),
      }),
    ).toMatchObject({ ok: false, reason: 'still_waiting' })
    expect(
      diagnoseEngagedStall(row, {
        ...opts,
        now: new Date('2026-10-25T12:56:00.000Z'),
      }),
    ).toMatchObject({ ok: true })
  })

  it('skips cold threads, closed labels, and exhausted nudge budget', () => {
    expect(
      diagnoseEngagedStall(
        lead({ messages: [lead().messages[1]!] }),
        opts,
      ),
    ).toMatchObject({ ok: false, reason: 'not_engaged' })
    expect(
      diagnoseEngagedStall(lead({ threadLabel: 'Not interested' }), opts),
    ).toMatchObject({ ok: false, reason: 'closed_label' })
    expect(
      diagnoseEngagedStall(lead({ engagedNudgeCount: 2 }), opts),
    ).toMatchObject({ ok: false, reason: 'max_nudges' })
  })

  it('lets an operator note skip the wait but not a live inbound', () => {
    const waiting = lead()
    expect(
      diagnoseEngagedStall(waiting, {
        ...opts,
        now: new Date('2026-10-21T13:30:00.000Z'),
        ignoreWindow: true,
      }),
    ).toMatchObject({ ok: true })
    const theirsLast = lead({
      messages: [
        ...lead().messages,
        {
          id: 'in2',
          sender: 'lead',
          text: 'Send the details',
          time: '2026-10-21T13:00:00.000Z',
        },
      ],
    })
    expect(
      diagnoseEngagedStall(theirsLast, { ...opts, ignoreWindow: true }),
    ).toMatchObject({ ok: false, reason: 'last_not_ours' })
  })

  it('does not nudge a chat that is circling', () => {
    const row = lead({
      messages: [
        {
          id: 'a1',
          sender: 'agent',
          text: 'I can send a short video. Would you like me to send it?',
          time: '2026-10-20T12:00:00.000Z',
        },
        { id: 'l1', sender: 'lead', text: 'Hello', time: '2026-10-20T12:10:00.000Z' },
        {
          id: 'a2',
          sender: 'agent',
          text: 'I can send a quick video. Would that be helpful?',
          time: '2026-10-21T12:56:00.000Z',
          status: 'read',
        },
        { id: 'l2', sender: 'lead', text: 'Hello', time: '2026-10-21T13:00:00.000Z' },
      ],
    })
    expect(diagnoseEngagedStall(row, opts)).toMatchObject({ ok: false, reason: 'conversation_loop' })
  })

  it('does not nudge when the only inbound is an autoresponder', () => {
    const row = lead({
      messages: [
        {
          id: 'in',
          sender: 'lead',
          text: "Thank you for your message. We're unavailable right now, please leave your message and we will respond to you shortly.",
          time: '2026-10-20T12:10:00.000Z',
        },
        lead().messages[1]!,
      ],
    })
    expect(diagnoseEngagedStall(row, opts)).toMatchObject({ ok: false, reason: 'auto_reply_only' })
  })

  it('stops once the thread already has the nudge cap, even if the counter was missed', () => {
    const nudge = {
      id: 'nudge',
      sender: 'agent' as const,
      text: "Hi Mrs, I'll leave this here. Tell me if it's useful, or I'll close it.",
      time: '2026-10-22T12:56:00.000Z',
      status: 'read' as const,
    }
    const row = lead({
      engagedNudgeCount: 0,
      messages: [...lead().messages, nudge, { ...nudge, id: 'nudge2', sender: 'me' }],
    })
    expect(diagnoseEngagedStall(row, opts)).toMatchObject({ ok: false, reason: 'max_nudges' })
  })

  it('builds a short check-in and keeps operator notes off the outbound text', () => {
    const plain = buildEngagedNudgeDraft(lead())
    expect(plain.toLowerCase()).toMatch(/leave this here/)
    expect(plain.toLowerCase()).not.toMatch(/circling back/)
    expect(plain).not.toMatch(/https?:\/\//)

    const withNote = buildEngagedNudgeDraft(
      lead({
        notes: [
          {
            id: 'n1',
            author: 'You',
            text: 'Ask if the ops lead is the right person, do not pitch again.',
            time: '2026-10-21T13:00:00.000Z',
          },
        ],
      }),
    )
    expect(withNote).toBe(plain)
    expect(withNote).not.toMatch(/ops lead/)
  })
})

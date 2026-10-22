import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { resetEnvCache } from '@/lib/env'
import { resetKvForTests } from '@/lib/kv'
import {
  draftsMeaningfullyDiffer,
  refreshQueuedReplyOnInbound,
} from '@/lib/leads/refresh-queued-reply'
import { getLead, saveLead } from '@/lib/repos'
import { getScheduledSend, saveScheduledSend } from '@/lib/repos/send-repo'
import { saveWorkspaceSchedule } from '@/lib/repos/schedule-repo'
import type { Lead, ScheduledSend } from '@/lib/schemas'

vi.mock('@/lib/inbox/classify-inbound', () => ({
  classifyInboundReply: vi.fn(async ({ replyText }: { replyText: string }) => {
    const { classifyLeadReply } = await import('@/lib/inbox/classify-reply')
    return classifyLeadReply(replyText)
  }),
}))

function baseLead(overrides: Partial<Lead> = {}): Lead {
  return {
    id: 'lead_1',
    workspaceId: 'ws_1',
    listenerId: 'lsn_1',
    name: '2348125654989',
    role: '',
    company: '',
    bio: '',
    source: 'whatsapp',
    listenerName: 'Lagos ops',
    channel: 'whatsapp',
    phone: '2348125654989',
    handle: '2348125654989',
    inboxStatus: 'needs-reply',
    threadLabel: 'Reply scheduled',
    flaggedAsHot: false,
    preview: 'Earlier reply',
    timestamp: '2026-10-12T19:00:00.000Z',
    unread: true,
    starred: false,
    intentScore: 80,
    dealEstimate: '',
    signalQuote: 'Boldbrim dispatch',
    signalContext: 'fleet + Boldbrim Logistics',
    reasons: [],
    currentDraft:
      'Happy to show you how it works if you have 15 mins. You can book a time here: https://calendar.example/x',
    leadApproval: 'approved',
    outreachDirection: 'fleet + Boldbrim Logistics',
    strategyNotes: '',
    autoReply: {
      scheduledAt: '2026-10-13T08:00:00.000Z',
      draft:
        'Happy to show you how it works if you have 15 mins. You can book a time here: https://calendar.example/x',
    },
    notes: [],
    messages: [
      {
        id: 'out_1',
        sender: 'agent',
        text: 'Hi, I noticed your posts for Boldbrim Logistics…',
        time: '2026-10-12T19:08:00.000Z',
      },
      {
        id: 'in_1',
        sender: 'lead',
        text: "I don't understand ur typing",
        time: '2026-10-12T19:27:00.000Z',
      },
      {
        id: 'in_2',
        sender: 'lead',
        text: 'Any advert u saw about Boldbrim Logistics is no longer available',
        time: '2026-10-12T20:33:00.000Z',
      },
    ],
    ...overrides,
  }
}

function queuedSend(overrides: Partial<ScheduledSend> = {}): ScheduledSend {
  return {
    id: 'snd_1',
    workspaceId: 'ws_1',
    listenerId: 'lsn_1',
    leadId: 'lead_1',
    channel: 'whatsapp',
    kind: 'direct',
    purpose: 'manual',
    to: '2348125654989',
    body: 'Happy to show you how it works if you have 15 mins. You can book a time here: https://calendar.example/x',
    status: 'queued',
    notBefore: '2026-10-13T08:00:00.000Z',
    reason: 'AI reply queued',
    createdAt: '2026-10-12T19:32:00.000Z',
    ...overrides,
  }
}

describe('refreshQueuedReplyOnInbound', () => {
  beforeEach(async () => {
    process.env.APP_MODE = 'demo'
    resetEnvCache()
    resetKvForTests()
    await saveWorkspaceSchedule({
      workspaceId: 'ws_1',
      windows: [
        {
          id: 'win_1',
          label: 'Lagos mornings',
          timeZone: 'Africa/Lagos',
          days: [1, 2, 3, 4, 5],
          startHour: 9,
          endHour: 12,
        },
      ],
      staggerMinutes: 8,
      quietFollowUpDays: 5,
      maxFollowUps: 2,
      updatedAt: '2026-10-12T10:00:00.000Z',
    })
  })

  afterEach(() => {
    resetKvForTests()
    resetEnvCache()
  })

  it('rewrites a queued calendar pitch when the lead says the advert is gone', async () => {
    await saveLead(baseLead())
    await saveScheduledSend(queuedSend())

    const result = await refreshQueuedReplyOnInbound('lead_1')
    expect(result.acted).toBe(true)
    expect(result.action).toBe('updated')

    const send = await getScheduledSend('snd_1')
    expect(send?.status).toBe('queued')
    expect(send?.body.toLowerCase()).not.toContain('calendar.example')
    expect(send?.body.toLowerCase()).toMatch(/sorry|confus|clarif/i)

    const lead = await getLead('lead_1')
    expect(lead?.autoReply?.draft).toBe(send?.body)
  })

  it('cancels a quiet follow-up immediately when the lead replies', async () => {
    await saveLead(
      baseLead({
        inboxStatus: 'needs-reply',
        threadLabel: 'Reply scheduled',
        autoReply: {
          scheduledAt: '2026-10-26T16:15:00.000Z',
          draft:
            'Hi there, quick bump on my earlier note. Quiet on my side — want a short ~2 min pitch video so it’s clearer why this matters, or should I close this?',
        },
        messages: [
          {
            id: 'out_1',
            sender: 'agent',
            text: 'Hi — saw you looking for riders…',
            time: '2026-10-20T11:13:00.000Z',
          },
          {
            id: 'in_1',
            sender: 'lead',
            text: "Hello! It's great to connect. We're ADL Express…",
            time: '2026-10-20T11:15:00.000Z',
          },
        ],
      }),
    )
    await saveScheduledSend(
      queuedSend({
        id: 'snd_follow',
        purpose: 'follow-up',
        body: 'Hi there, quick bump on my earlier note. Quiet on my side — want a short ~2 min pitch video…',
        notBefore: '2026-10-26T16:15:00.000Z',
        reason: 'Quiet follow-up after 5 quiet day(s)',
      }),
    )

    const result = await refreshQueuedReplyOnInbound('lead_1')
    expect(result.acted).toBe(true)
    expect(result.action).toBe('cancelled')
    expect(result.quietFollowUpsCancelled).toBe(1)
    expect((await getScheduledSend('snd_follow'))?.status).toBe('blocked')
    const lead = await getLead('lead_1')
    expect(lead?.autoReply).toBeUndefined()
    expect(lead?.notes.some((note) => /Quiet follow-up cancelled/i.test(note.text))).toBe(true)
  })

  it('cancels the queued reply when the lead declines', async () => {
    await saveLead(
      baseLead({
        messages: [
          {
            id: 'out_1',
            sender: 'agent',
            text: 'Hi — quick chat about dispatch?',
            time: '2026-10-12T19:08:00.000Z',
          },
          {
            id: 'in_1',
            sender: 'lead',
            text: 'Not interested, thanks.',
            time: '2026-10-12T19:40:00.000Z',
          },
        ],
      }),
    )
    await saveScheduledSend(queuedSend())

    const result = await refreshQueuedReplyOnInbound('lead_1')
    expect(result.action).toBe('cancelled')
    expect((await getScheduledSend('snd_1'))?.status).toBe('blocked')
    const lead = await getLead('lead_1')
    expect(lead?.autoReply).toBeUndefined()
    expect(lead?.threadLabel).toBe('Not interested')
  })

  it('lets the model mark a close-out as Not interested even when keywords would stay Interested', async () => {
    const { classifyInboundReply } = await import('@/lib/inbox/classify-inbound')
    vi.mocked(classifyInboundReply).mockResolvedValueOnce('not_interested')
    await saveLead(
      baseLead({
        threadLabel: 'Interested',
        autoReply: undefined,
        currentDraft: '',
        messages: [
          {
            id: 'out_1',
            sender: 'agent',
            text: 'Still useful on your side, or should I close this out?',
            time: '2026-10-22T16:25:00.000Z',
          },
          {
            id: 'in_1',
            sender: 'lead',
            text: 'Close this out please',
            time: '2026-10-22T16:27:00.000Z',
          },
        ],
      }),
    )

    const result = await refreshQueuedReplyOnInbound('lead_1')
    expect(result.threadLabel).toBe('Not interested')
    expect((await getLead('lead_1'))?.threadLabel).toBe('Not interested')
  })
})

describe('draftsMeaningfullyDiffer', () => {
  it('ignores link-only / punctuation noise', () => {
    expect(
      draftsMeaningfullyDiffer(
        'Happy to show you how it works. https://a.example/x',
        'Happy to show you how it works https://b.example/y',
      ),
    ).toBe(false)
  })

  it('flags real content changes', () => {
    expect(
      draftsMeaningfullyDiffer(
        'Happy to show you how it works if you have 15 mins.',
        'Sorry about the confusion — what are you focused on with deliveries?',
      ),
    ).toBe(true)
  })
})

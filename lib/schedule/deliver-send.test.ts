import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AppError } from '@/lib/errors'
import { resetEnvCache } from '@/lib/env'
import { resetKvForTests } from '@/lib/kv'
import { getLead, getMember, saveLead, saveMember, saveScheduledSend } from '@/lib/repos'
import { getScheduledSend } from '@/lib/repos/send-repo'
import { deliverScheduledSend } from '@/lib/schedule/deliver-send'
import { leadHasInboundReply } from '@/lib/schedule/quiet-followups'
import type { Lead, GroupMember } from '@/lib/schemas'

vi.mock('@/lib/channels', () => ({
  ensureChannelAdapters: () => undefined,
  getChannelAdapter: () => ({
    channel: 'whatsapp',
    sendDirectMessage: vi.fn(async () => {
      throw new AppError('channel_disconnected', 'WhatsApp session is not connected')
    }),
  }),
}))

function lead(partial: Partial<Lead> = {}): Lead {
  return {
    id: 'lead_fail',
    workspaceId: 'ws_1',
    listenerId: 'lsn_1',
    name: 'Ada',
    role: '',
    company: '',
    bio: '',
    source: 'whatsapp',
    listenerName: 'Lagos',
    channel: 'whatsapp',
    phone: '2348100164055',
    handle: '2348100164055',
    inboxStatus: 'sent',
    threadLabel: 'Reply scheduled',
    flaggedAsHot: false,
    preview: 'hi',
    timestamp: '2026-10-06T10:00:00.000Z',
    unread: false,
    starred: false,
    intentScore: 40,
    dealEstimate: '',
    signalQuote: '',
    signalContext: '',
    reasons: [],
    currentDraft: 'Hi there from Kilo',
    leadApproval: 'approved',
    messages: [],
    notes: [],
    autoReply: {
      scheduledAt: '2026-10-13T08:00:00.000Z',
      draft: 'Hi there from Kilo',
    },
    memberId: 'mem_fail',
    ...partial,
  }
}

function member(): GroupMember {
  return {
    id: 'mem_fail',
    workspaceId: 'ws_1',
    listenerId: 'lsn_1',
    channelUserId: '2348100164055',
    name: 'Ada',
    company: '',
    messagesCount: 1,
    status: 'evaluating',
    aiMindCategory: 'should-reach',
    aiMindThought: 'Fleet fit',
    lastSnippet: 'we are available',
    reasoning: '',
    messages: [],
    outboundScheduledAt: '2026-10-13T08:00:00.000Z',
    inMind: true,
  }
}

describe('deliver-send helpers', () => {
  it('cancels follow-up path when lead already replied', () => {
    const row = {
      messages: [
        { id: '1', sender: 'agent', text: 'hi', time: '2026-10-01T00:00:00.000Z' },
        { id: '2', sender: 'lead', text: 'ok', time: '2026-10-02T00:00:00.000Z' },
      ],
    } as Lead
    expect(leadHasInboundReply(row)).toBe(true)
  })
})

describe('deliverScheduledSend honesty', () => {
  beforeEach(() => {
    resetEnvCache()
    resetKvForTests()
  })

  afterEach(() => {
    resetKvForTests()
    resetEnvCache()
  })

  it('marks failed and clears scheduled UI — never looks delivered', async () => {
    await saveLead(lead())
    await saveMember(member())
    await saveScheduledSend({
      id: 'snd_fail',
      workspaceId: 'ws_1',
      listenerId: 'lsn_1',
      leadId: 'lead_fail',
      memberId: 'mem_fail',
      channel: 'whatsapp',
      kind: 'direct',
      purpose: 'first-dm',
      to: '2348100164055',
      body: 'Hi there from Kilo',
      status: 'queued',
      notBefore: '2026-10-01T08:00:00.000Z',
      createdAt: '2026-10-01T07:00:00.000Z',
    })

    const result = await deliverScheduledSend('snd_fail')
    expect(result.status).toBe('failed')

    const send = await getScheduledSend('snd_fail')
    expect(send?.status).toBe('failed')

    const nextLead = await getLead('lead_fail')
    expect(nextLead?.autoReply).toBeUndefined()
    expect(nextLead?.inboxStatus).toBe('sent')
    expect(nextLead?.threadLabel).toBe('Send failed')
    expect(nextLead?.messages).toHaveLength(0)
    expect(nextLead?.notes.some((note) => /failed — nothing was delivered/i.test(note.text))).toBe(
      true,
    )

    const nextMember = await getMember('mem_fail')
    expect(nextMember?.outboundScheduledAt).toBeUndefined()
    expect(nextMember?.status).not.toBe('reached-out')
  })

  it('rewrites a queued shipper follow-up that offers the pitch video', async () => {
    await saveLead(
      lead({
        signalRole: 'shipper',
        signalQuote: 'Mile 2 to Epe. Any rider please Dm',
        autoReply: {
          scheduledAt: '2026-10-13T08:00:00.000Z',
          draft: 'I can still send a short ~2 min pitch video if helpful.',
        },
      }),
    )
    await saveMember(member())
    await saveScheduledSend({
      id: 'snd_shipper',
      workspaceId: 'ws_1',
      listenerId: 'lsn_1',
      leadId: 'lead_fail',
      memberId: 'mem_fail',
      channel: 'whatsapp',
      kind: 'direct',
      purpose: 'follow-up',
      to: '2348100164055',
      body: 'Hi Ada, quick bump. I can still send a short ~2 min pitch video if helpful.',
      status: 'queued',
      notBefore: '2026-10-01T08:00:00.000Z',
      createdAt: '2026-10-01T07:00:00.000Z',
    })

    const result = await deliverScheduledSend('snd_shipper')
    expect(result.status).toBe('failed')
    const send = await getScheduledSend('snd_shipper')
    expect(send?.body.toLowerCase()).toMatch(/rider|number|contact/)
    expect(send?.body.toLowerCase()).not.toMatch(/pitch video/)
  })
})

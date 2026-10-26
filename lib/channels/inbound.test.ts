import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { ingestWebhookEvent } from '@/lib/channels/inbound'
import { recordSystemDirectSend, wasInitiatedBySystem } from '@/lib/channels/system-dm'
import { resetEnvCache } from '@/lib/env'
import { getKv, resetKvForTests } from '@/lib/kv'
import {
  getLead,
  getMember,
  keys,
  listMembers,
  saveLead,
  saveListener,
} from '@/lib/repos'
import type { Lead } from '@/lib/schemas'

function baseLead(overrides: Partial<Lead> = {}): Lead {
  return {
    id: 'lead_1',
    workspaceId: 'ws_1',
    listenerId: 'lsn_1',
    name: 'Ada',
    role: '',
    company: '',
    bio: '',
    source: 'whatsapp',
    listenerName: 'Lagos ops',
    channel: 'whatsapp',
    phone: '2348012345678',
    handle: '2348012345678',
    inboxStatus: 'sent',
    threadLabel: 'Sent',
    flaggedAsHot: false,
    preview: 'Hello',
    timestamp: '2026-10-06T10:00:00.000Z',
    unread: false,
    starred: false,
    intentScore: 40,
    dealEstimate: '',
    signalQuote: '',
    signalContext: '',
    reasons: [],
    currentDraft: '',
    leadApproval: 'approved',
    outreachDirection: 'Fleet ops — reference dispatch pain',
    messages: [],
    notes: [],
    ...overrides,
  }
}

describe('webhook ingest', () => {
  beforeEach(() => {
    process.env.APP_MODE = 'demo'
    resetEnvCache()
    resetKvForTests()
  })

  afterEach(() => {
    resetKvForTests()
    resetEnvCache()
  })

  it('stores group messages then keeps deleted copies', async () => {
    await saveListener({
      id: 'lsn_1',
      workspaceId: 'ws_1',
      slug: 'lagos-ops',
      name: 'Lagos ops',
      channel: 'whatsapp',
      status: 'active',
      groupId: '120363@g.us',
      avoidAdmins: true,
      activeStreamId: null,
      createdAt: '2026-10-06T10:00:00.000Z',
      updatedAt: '2026-10-06T10:00:00.000Z',
    })
    await ingestWebhookEvent('whatsapp', {
      kind: 'inbound',
      message: {
        externalId: 'wamid.1',
        groupId: '120363@g.us',
        senderId: '2348012345678',
        senderName: 'Ada',
        text: 'Need a TMS',
        sentAt: '2026-10-06T10:01:00.000Z',
        isDirect: false,
      },
    })
    const members = await listMembers('lsn_1')
    expect(members).toHaveLength(1)
    expect(members[0]?.messages[0]?.text).toBe('Need a TMS')

    await ingestWebhookEvent('whatsapp', { kind: 'deleted', externalId: 'wamid.1' })
    const member = await getMember(members[0]!.id)
    expect(member?.messages[0]?.deletedAt).toBeTruthy()
  })

  it('drops group messages when no active listener is attached', async () => {
    const result = await ingestWebhookEvent('whatsapp', {
      kind: 'inbound',
      message: {
        externalId: 'wamid.orphan',
        groupId: '999@g.us',
        senderId: '2348012345678',
        senderName: 'Ada',
        text: 'Nobody listening',
        sentAt: '2026-10-06T10:01:00.000Z',
        isDirect: false,
      },
    })
    expect(result).toMatchObject({ accepted: false, ignored: true })
    expect(await getKv().get(keys.webhookDedupe('whatsapp', 'wamid.orphan'))).toBeNull()
  })

  it('drops cold personal messages with no system outreach', async () => {
    const result = await ingestWebhookEvent('whatsapp', {
      kind: 'inbound',
      message: {
        externalId: 'dm.cold',
        groupId: '2348099999999',
        senderId: '2348099999999',
        senderName: 'Stranger',
        text: 'Hi, who is this?',
        sentAt: '2026-10-06T10:01:00.000Z',
        isDirect: true,
      },
    })
    expect(result).toMatchObject({ accepted: false, ignored: true })
  })

  it('drops personal replies when only a phone "me" message exists', async () => {
    await saveLead(
      baseLead({
        messages: [
          {
            id: 'phone.1',
            sender: 'me',
            text: 'Sent from my phone',
            time: '2026-10-06T10:00:00.000Z',
            status: 'sent',
          },
        ],
      }),
    )
    const result = await ingestWebhookEvent('whatsapp', {
      kind: 'inbound',
      message: {
        externalId: 'dm.phone-thread',
        groupId: '2348012345678',
        senderId: '2348012345678',
        senderName: 'Ada',
        text: 'Replying to phone chat',
        sentAt: '2026-10-06T10:02:00.000Z',
        isDirect: true,
      },
    })
    expect(result).toMatchObject({ accepted: false, ignored: true })
    expect(await getKv().get(keys.systemDmInitiated('whatsapp', '2348012345678'))).toBeNull()
  })

  it('ignores phone message.sent when the thread was not system-initiated', async () => {
    await saveLead(baseLead())
    const result = await ingestWebhookEvent('whatsapp', {
      kind: 'sent',
      externalId: 'phone.out.9',
      to: '2348012345678',
      sentAt: '2026-10-06T10:00:00.000Z',
      text: 'Sent from my phone',
    })
    expect(result).toMatchObject({ accepted: false, ignored: true })
    expect(await getKv().get(keys.systemDmInitiated('whatsapp', '2348012345678'))).toBeNull()
    const lead = await getLead('lead_1')
    expect(lead?.messages).toHaveLength(0)
  })

  it('mirrors phone message.sent into system-initiated threads as me', async () => {
    await saveLead(baseLead())
    await recordSystemDirectSend({
      channel: 'whatsapp',
      leadId: 'lead_1',
      externalId: 'sys.out.0',
      text: 'Hi from SignalRoom',
      sentAt: '2026-10-06T09:00:00.000Z',
    })
    const result = await ingestWebhookEvent('whatsapp', {
      kind: 'sent',
      externalId: 'phone.out.10',
      to: '2348012345678',
      sentAt: '2026-10-06T10:05:00.000Z',
      text: 'Quick follow-up from my phone',
      replyToText: 'Sounds good',
    })
    expect(result).toMatchObject({ accepted: true, reason: 'stored_phone_dm' })
    const lead = await getLead('lead_1')
    const phoneMsg = lead?.messages.find((item) => item.id === 'phone.out.10')
    expect(phoneMsg).toMatchObject({
      sender: 'me',
      text: 'Quick follow-up from my phone',
      replyToText: 'Sounds good',
    })
  })

  it('does not mirror a Wasender echo of a message we just sent', async () => {
    await saveLead(baseLead())
    await recordSystemDirectSend({
      channel: 'whatsapp',
      leadId: 'lead_1',
      externalId: 'sys.out.echo',
      text: 'Hi there, circling back on my last note.',
      sentAt: '2026-10-06T10:00:00.000Z',
    })
    const result = await ingestWebhookEvent('whatsapp', {
      kind: 'sent',
      externalId: 'phone.echo',
      to: '2348012345678',
      sentAt: '2026-10-06T10:02:00.000Z',
      text: 'Hi there, circling back on my last note.',
    })
    expect(result).toMatchObject({ accepted: false, duplicate: true, reason: 'echo_of_system_send' })
    const lead = await getLead('lead_1')
    expect(lead?.messages.filter((item) => /circling back/i.test(item.text))).toHaveLength(1)
  })

  it('accepts personal replies only after recordSystemDirectSend', async () => {
    await saveLead(baseLead())
    await recordSystemDirectSend({
      channel: 'whatsapp',
      leadId: 'lead_1',
      externalId: 'sys.out.1',
      text: 'Hi Ada — saw your note about dispatch.',
      sentAt: '2026-10-06T10:00:00.000Z',
    })
    expect(wasInitiatedBySystem((await getLead('lead_1'))!)).toBe(true)

    const result = await ingestWebhookEvent('whatsapp', {
      kind: 'inbound',
      message: {
        externalId: 'dm.reply',
        groupId: '2348012345678',
        senderId: '2348012345678',
        senderName: 'Ada',
        text: 'Sounds good',
        sentAt: '2026-10-06T10:02:00.000Z',
        isDirect: true,
        replyToId: 'sys.out.1',
        replyToText: 'Hi Ada — saw your note about dispatch.',
      },
    })
    expect(result).toMatchObject({
      accepted: true,
      duplicate: false,
      pendingQueuedReplyRefreshLeadId: 'lead_1',
    })
    const lead = await getLead('lead_1')
    expect(lead?.messages.some((item) => item.id === 'dm.reply' && item.sender === 'lead')).toBe(
      true,
    )
    expect(lead?.messages.find((item) => item.id === 'dm.reply')).toMatchObject({
      replyToId: 'sys.out.1',
      replyToText: 'Hi Ada — saw your note about dispatch.',
    })
    expect(lead?.messages.some((item) => item.id === 'sys.out.1' && item.sender === 'agent')).toBe(
      true,
    )
  })

  it('updates delivery status only for system-anchored outbound ids', async () => {
    await saveLead(baseLead())
    await recordSystemDirectSend({
      channel: 'whatsapp',
      leadId: 'lead_1',
      externalId: 'sys.out.1',
      text: 'Hello',
      sentAt: '2026-10-06T10:00:00.000Z',
      status: 'queued',
    })

    await ingestWebhookEvent('whatsapp', {
      kind: 'receipt',
      externalId: 'sys.out.1',
      status: 'read',
    })
    const lead = await getLead('lead_1')
    expect(lead?.messages.find((item) => item.id === 'sys.out.1')?.status).toBe('read')
  })

  it('applies delivery receipts when Wasender WA id differs from numeric msgId', async () => {
    await saveLead({
      ...baseLead(),
      currentDraft: 'Hello',
    })
    await recordSystemDirectSend({
      channel: 'whatsapp',
      leadId: 'lead_1',
      externalId: '3EB0A9F21CB4AA629381CA',
      alternateIds: ['87626797'],
      text: 'Hello',
      sentAt: '2026-10-06T10:00:00.000Z',
      status: 'sent',
    })
    expect((await getLead('lead_1'))?.currentDraft).toBe('')

    await ingestWebhookEvent('whatsapp', {
      kind: 'receipt',
      externalId: '3EB0A9F21CB4AA629381CA',
      alternateIds: ['87626797'],
      status: 'delivered',
    })
    const lead = await getLead('lead_1')
    expect(lead?.messages.find((item) => item.id === '3EB0A9F21CB4AA629381CA')?.status).toBe(
      'delivered',
    )
  })
})

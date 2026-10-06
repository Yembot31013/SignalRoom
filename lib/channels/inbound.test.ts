import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { ingestWebhookEvent, wasInitiatedByUs } from '@/lib/channels/inbound'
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
    messages: [
      {
        id: 'out.1',
        sender: 'me',
        text: 'Hello',
        time: '2026-10-06T10:00:00.000Z',
        status: 'queued',
      },
    ],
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
    expect(members[0]?.messages[0]?.deletedAt).toBeUndefined()

    await ingestWebhookEvent('whatsapp', { kind: 'deleted', externalId: 'wamid.1' })
    const member = await getMember(members[0]!.id)
    expect(member?.messages[0]?.text).toBe('Need a TMS')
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
    expect(result).toEqual({ accepted: false, ignored: true })
    expect(await getKv().get(keys.webhookDedupe('whatsapp', 'wamid.orphan'))).toBeNull()
  })

  it('drops group messages when listener is paused', async () => {
    await saveListener({
      id: 'lsn_paused',
      workspaceId: 'ws_1',
      slug: 'paused-ops',
      name: 'Paused ops',
      channel: 'whatsapp',
      status: 'paused',
      groupId: '120363@g.us',
      avoidAdmins: true,
      activeStreamId: null,
      createdAt: '2026-10-06T10:00:00.000Z',
      updatedAt: '2026-10-06T10:00:00.000Z',
    })
    const result = await ingestWebhookEvent('whatsapp', {
      kind: 'inbound',
      message: {
        externalId: 'wamid.paused',
        groupId: '120363@g.us',
        senderId: '2348012345678',
        senderName: 'Ada',
        text: 'Still chatting',
        sentAt: '2026-10-06T10:01:00.000Z',
        isDirect: false,
      },
    })
    expect(result).toEqual({ accepted: false, ignored: true })
    expect(await listMembers('lsn_paused')).toHaveLength(0)
  })

  it('drops cold personal messages with no lead', async () => {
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
    expect(result).toEqual({ accepted: false, ignored: true })
    expect(await getKv().get(keys.webhookDedupe('whatsapp', 'dm.cold'))).toBeNull()
  })

  it('drops personal messages when we never messaged first', async () => {
    await saveLead(
      baseLead({
        messages: [],
        inboxStatus: 'needs-reply',
        threadLabel: 'Needs reply',
      }),
    )
    const result = await ingestWebhookEvent('whatsapp', {
      kind: 'inbound',
      message: {
        externalId: 'dm.unsolicited',
        groupId: '2348012345678',
        senderId: '2348012345678',
        senderName: 'Ada',
        text: 'Hey',
        sentAt: '2026-10-06T10:01:00.000Z',
        isDirect: true,
      },
    })
    expect(result).toEqual({ accepted: false, ignored: true })
    const lead = await getLead('lead_1')
    expect(lead?.messages).toHaveLength(0)
  })

  it('accepts personal replies only after we initiated the thread', async () => {
    await saveLead(baseLead())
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
      },
    })
    expect(result).toEqual({ accepted: true, duplicate: false })
    const lead = await getLead('lead_1')
    expect(lead?.messages.some((item) => item.id === 'dm.reply')).toBe(true)
    expect(lead?.inboxStatus).toBe('got-reply')
  })

  it('updates inbox delivery status for an anchored lead message', async () => {
    await saveLead(baseLead())
    await getKv().set(keys.messageAnchor('whatsapp', 'out.1'), { kind: 'lead', id: 'lead_1' })

    await ingestWebhookEvent('whatsapp', {
      kind: 'receipt',
      externalId: 'out.1',
      status: 'read',
    })
    const lead = await getLead('lead_1')
    expect(lead?.messages[0]?.status).toBe('read')
  })

  it('detects system-initiated threads', () => {
    expect(wasInitiatedByUs(baseLead())).toBe(true)
    expect(wasInitiatedByUs(baseLead({ messages: [] }))).toBe(false)
  })
})

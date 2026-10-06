import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { ingestWebhookEvent } from '@/lib/channels/inbound'
import { resetEnvCache } from '@/lib/env'
import { getKv, resetKvForTests } from '@/lib/kv'
import { getLead, getMember, keys, listMembers, saveLead, saveListener } from '@/lib/repos'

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

  it('updates inbox delivery status for an anchored lead message', async () => {
    await saveLead({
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
    })
    await getKv().set(keys.messageAnchor('whatsapp', 'out.1'), { kind: 'lead', id: 'lead_1' })

    await ingestWebhookEvent('whatsapp', {
      kind: 'receipt',
      externalId: 'out.1',
      status: 'read',
    })
    const lead = await getLead('lead_1')
    expect(lead?.messages[0]?.status).toBe('read')
  })
})

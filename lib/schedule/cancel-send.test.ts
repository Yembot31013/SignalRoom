import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { resetEnvCache } from '@/lib/env'
import { resetKvForTests } from '@/lib/kv'
import { getLead, saveLead, saveScheduledSend } from '@/lib/repos'
import { getScheduledSend } from '@/lib/repos/send-repo'
import { cancelAllQueuedSends, cancelScheduledSend } from '@/lib/schedule/cancel-send'
import type { Lead } from '@/lib/schemas'

function lead(): Lead {
  return {
    id: 'lead_1',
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
    threadLabel: 'Sent',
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
    currentDraft: '',
    leadApproval: 'approved',
    messages: [],
    notes: [],
    autoReply: {
      scheduledAt: '2026-10-13T08:00:00.000Z',
      draft: 'Hi there, quick follow-up…',
    },
  }
}

describe('cancelScheduledSend', () => {
  beforeEach(() => {
    process.env.APP_MODE = 'demo'
    resetEnvCache()
    resetKvForTests()
  })

  afterEach(() => {
    resetKvForTests()
    resetEnvCache()
  })

  it('blocks a queued send and clears lead autoReply', async () => {
    await saveLead(lead())
    await saveScheduledSend({
      id: 'snd_1',
      workspaceId: 'ws_1',
      listenerId: 'lsn_1',
      leadId: 'lead_1',
      channel: 'whatsapp',
      kind: 'direct',
      purpose: 'follow-up',
      to: '2348100164055',
      body: 'Hi there, quick follow-up…',
      status: 'queued',
      notBefore: '2026-10-13T08:00:00.000Z',
      createdAt: '2026-10-10T12:00:00.000Z',
    })

    const result = await cancelScheduledSend('ws_1', 'snd_1')
    expect(result.ok).toBe(true)
    expect((await getScheduledSend('snd_1'))?.status).toBe('blocked')
    expect((await getLead('lead_1'))?.autoReply).toBeUndefined()
  })

  it('cancels all queued rows in the workspace', async () => {
    await saveScheduledSend({
      id: 'snd_a',
      workspaceId: 'ws_1',
      listenerId: 'lsn_gone',
      channel: 'whatsapp',
      kind: 'direct',
      purpose: 'follow-up',
      to: '2348100164055',
      body: 'Follow-up A',
      status: 'queued',
      notBefore: '2026-10-13T08:00:00.000Z',
      createdAt: '2026-10-10T12:00:00.000Z',
    })
    await saveScheduledSend({
      id: 'snd_b',
      workspaceId: 'ws_1',
      listenerId: 'lsn_gone',
      channel: 'whatsapp',
      kind: 'direct',
      purpose: 'follow-up',
      to: '2348109280969',
      body: 'Follow-up B',
      status: 'deferred',
      notBefore: '2026-10-13T08:00:00.000Z',
      createdAt: '2026-10-10T12:00:00.000Z',
    })
    await saveScheduledSend({
      id: 'snd_sent',
      workspaceId: 'ws_1',
      listenerId: 'lsn_gone',
      channel: 'whatsapp',
      kind: 'direct',
      purpose: 'first-dm',
      to: '2348000000000',
      body: 'Already out',
      status: 'sent',
      notBefore: '2026-10-01T08:00:00.000Z',
      createdAt: '2026-10-01T07:00:00.000Z',
    })

    const result = await cancelAllQueuedSends('ws_1')
    expect(result.cancelled).toBe(2)
    expect((await getScheduledSend('snd_a'))?.status).toBe('blocked')
    expect((await getScheduledSend('snd_b'))?.status).toBe('blocked')
    expect((await getScheduledSend('snd_sent'))?.status).toBe('sent')
  })
})

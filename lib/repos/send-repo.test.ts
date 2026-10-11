import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { resetEnvCache } from '@/lib/env'
import { getKv, resetKvForTests } from '@/lib/kv'
import { keys } from '@/lib/repos/keys'
import { getScheduledSend, listDueSends, saveScheduledSend } from '@/lib/repos/send-repo'
import { STALE_SENDING_MS } from '@/lib/schedule/due-send-policy'

describe('send-repo due index', () => {
  beforeEach(() => {
    process.env.APP_MODE = 'demo'
    process.env.NODE_ENV = 'test'
    resetEnvCache()
    resetKvForTests()
  })

  afterEach(() => {
    resetKvForTests()
    resetEnvCache()
  })

  it('keeps sending rows in the due index for crash recovery', async () => {
    const send = await saveScheduledSend({
      id: 'snd_sending',
      workspaceId: 'ws_1',
      listenerId: 'lsn_1',
      leadId: 'lead_1',
      channel: 'whatsapp',
      kind: 'direct',
      purpose: 'first-dm',
      to: '234801',
      body: 'Hi',
      status: 'sending',
      notBefore: '2026-01-01T00:00:00.000Z',
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: new Date(Date.now() - STALE_SENDING_MS - 1000).toISOString(),
    })

    const dueIds = await getKv().smembers(keys.sendDue())
    expect(dueIds).toContain(send.id)

    const due = await listDueSends(10)
    expect(due.map((row) => row.id)).toContain(send.id)
  })

  it('removes sent rows from the due index', async () => {
    await saveScheduledSend({
      id: 'snd_sent',
      workspaceId: 'ws_1',
      listenerId: 'lsn_1',
      leadId: 'lead_1',
      channel: 'whatsapp',
      kind: 'direct',
      purpose: 'first-dm',
      to: '234801',
      body: 'Hi',
      status: 'sent',
      notBefore: '2026-01-01T00:00:00.000Z',
      createdAt: '2026-01-01T00:00:00.000Z',
      sentAt: '2026-01-01T00:01:00.000Z',
    })

    const dueIds = await getKv().smembers(keys.sendDue())
    expect(dueIds).not.toContain('snd_sent')
    expect(await getScheduledSend('snd_sent')).toMatchObject({ status: 'sent' })
  })
})

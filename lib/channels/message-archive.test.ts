import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { resetEnvCache } from '@/lib/env'
import { resetKvForTests } from '@/lib/kv'
import {
  appendArchiveMessages,
  emptyMessageArchive,
  getMessageArchive,
  listArchiveMessagesBySender,
  searchMessageArchive,
} from './message-archive'

describe('message archive', () => {
  beforeEach(() => {
    process.env.APP_MODE = 'demo'
    resetEnvCache()
    resetKvForTests()
  })

  afterEach(() => {
    resetKvForTests()
    resetEnvCache()
  })

  it('stores JSONL chunks and finds keywords without duplicates', async () => {
    const base = emptyMessageArchive({
      listenerId: 'lsn_a',
      workspaceId: 'ws_a',
      channel: 'telegram',
      groupId: '-100',
    })
    const first = await appendArchiveMessages(base, [
      {
        id: 'm1',
        senderId: '1',
        senderName: 'Ada',
        text: 'We run a logistics fleet in Lekki',
        sentAt: '2026-10-07T10:00:00.000Z',
      },
      {
        id: 'm2',
        senderId: '2',
        senderName: 'Ben',
        text: 'Looking for a single rider job',
        sentAt: '2026-10-07T10:01:00.000Z',
      },
    ])
    expect(first.appended).toBe(2)
    const again = await appendArchiveMessages(first.index, [
      {
        id: 'm1',
        senderId: '1',
        senderName: 'Ada',
        text: 'We run a logistics fleet in Lekki',
        sentAt: '2026-10-07T10:00:00.000Z',
      },
    ])
    expect(again.appended).toBe(0)
    expect(again.skipped).toBe(1)

    const index = await getMessageArchive('lsn_a')
    expect(index?.messageCount).toBe(2)
    const hits = await searchMessageArchive(index!, 'fleet')
    expect(hits).toHaveLength(1)
    expect(hits[0]?.senderName).toBe('Ada')

    const bySender = await listArchiveMessagesBySender(index!, '1', { limit: 10 })
    expect(bySender).toHaveLength(1)
    expect(bySender[0]?.text).toContain('fleet')
  })
})

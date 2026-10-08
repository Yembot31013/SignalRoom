import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { resetEnvCache } from '@/lib/env'
import { resetKvForTests } from '@/lib/kv'
import {
  ARCHIVE_ACTIVITY_TIMEZONE,
  calendarDayKey,
  getArchiveActivityStats,
  recordArchiveActivity,
  rollingWeekDayKeys,
  summarizeActivityFromMessages,
} from './archive-activity'
import {
  appendArchiveMessages,
  emptyMessageArchive,
} from './message-archive'

describe('archive activity', () => {
  beforeEach(() => {
    process.env.APP_MODE = 'demo'
    resetEnvCache()
    resetKvForTests()
  })

  afterEach(() => {
    resetKvForTests()
    resetEnvCache()
  })

  it('builds calendar day keys in Africa/Lagos', () => {
    // 2026-10-08 01:30 UTC = still 08 Oct in Lagos (UTC+1)
    expect(calendarDayKey('2026-10-08T01:30:00.000Z')).toBe('2026-10-08')
    // 2026-10-07 23:30 UTC = 08 Oct 00:30 Lagos
    expect(calendarDayKey('2026-10-07T23:30:00.000Z')).toBe('2026-10-08')
  })

  it('summarizes today vs rolling week from messages', () => {
    const now = new Date('2026-10-08T12:00:00.000Z')
    const week = rollingWeekDayKeys(now)
    expect(week[0]).toBe('2026-10-08')
    expect(week).toHaveLength(7)

    const stats = summarizeActivityFromMessages(
      [
        {
          id: '1',
          senderId: 'a',
          senderName: 'A',
          text: 'today',
          sentAt: '2026-10-08T09:00:00.000Z',
        },
        {
          id: '2',
          senderId: 'a',
          senderName: 'A',
          text: 'today again',
          sentAt: '2026-10-08T10:00:00.000Z',
        },
        {
          id: '3',
          senderId: 'b',
          senderName: 'B',
          text: 'yesterday',
          sentAt: '2026-10-07T10:00:00.000Z',
        },
        {
          id: '4',
          senderId: 'c',
          senderName: 'C',
          text: 'old',
          sentAt: '2026-09-01T10:00:00.000Z',
        },
      ],
      { now },
    )

    expect(stats.timeZone).toBe(ARCHIVE_ACTIVITY_TIMEZONE)
    expect(stats.messagesToday).toBe(2)
    expect(stats.speakersToday).toBe(1)
    expect(stats.messagesThisWeek).toBe(3)
    expect(stats.speakersThisWeek).toBe(2)
  })

  it('persists day counters via append and reads them back', async () => {
    const now = new Date('2026-10-08T15:00:00.000Z')
    await appendArchiveMessages(
      emptyMessageArchive({
        listenerId: 'lsn_act',
        workspaceId: 'ws_act',
        channel: 'telegram',
        groupId: '-100',
      }),
      [
        {
          id: 'm1',
          senderId: '11',
          senderName: 'Ada',
          text: 'hello fleet',
          sentAt: '2026-10-08T08:00:00.000Z',
        },
        {
          id: 'm2',
          senderId: '22',
          senderName: 'Ben',
          text: 'need riders',
          sentAt: '2026-10-06T08:00:00.000Z',
        },
      ],
    )

    const stats = await getArchiveActivityStats('lsn_act', { now })
    expect(stats.messagesToday).toBe(1)
    expect(stats.speakersToday).toBe(1)
    expect(stats.messagesThisWeek).toBe(2)
    expect(stats.speakersThisWeek).toBe(2)
  })

  it('recordArchiveActivity is additive per day', async () => {
    await recordArchiveActivity('lsn_add', [
      {
        id: 'x1',
        senderId: '1',
        senderName: 'One',
        text: 'a',
        sentAt: '2026-10-08T08:00:00.000Z',
      },
    ])
    await recordArchiveActivity('lsn_add', [
      {
        id: 'x2',
        senderId: '2',
        senderName: 'Two',
        text: 'b',
        sentAt: '2026-10-08T09:00:00.000Z',
      },
    ])
    const stats = await getArchiveActivityStats('lsn_add', {
      now: new Date('2026-10-08T12:00:00.000Z'),
    })
    expect(stats.messagesToday).toBe(2)
    expect(stats.speakersToday).toBe(2)
  })

  it('falls back to roster received messages when archive counters are empty', async () => {
    const stats = await getArchiveActivityStats('lsn_wa', {
      now: new Date('2026-10-08T12:00:00.000Z'),
      rosterFallback: [
        {
          senderId: '234801',
          sentAt: '2026-10-08T09:00:00.000Z',
          direction: 'received',
        },
        {
          senderId: '234801',
          sentAt: '2026-10-07T09:00:00.000Z',
          direction: 'received',
        },
        {
          senderId: '234802',
          sentAt: '2026-10-08T10:00:00.000Z',
          direction: 'sent',
        },
      ],
    })
    expect(stats.messagesToday).toBe(1)
    expect(stats.speakersToday).toBe(1)
    expect(stats.messagesThisWeek).toBe(2)
    expect(stats.speakersThisWeek).toBe(1)
  })
})

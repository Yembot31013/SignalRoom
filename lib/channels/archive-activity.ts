import {
  getMessageArchive,
  readArchiveChunk,
  type ArchiveMessage,
  type MessageArchiveIndex,
} from '@/lib/channels/message-archive'
import { getKv } from '@/lib/kv'
import { keys } from '@/lib/repos/keys'

/** Default ops timezone for “today / this week” in West Africa markets. */
export const ARCHIVE_ACTIVITY_TIMEZONE = 'Africa/Lagos'

export type ArchiveActivityStats = {
  timeZone: string
  today: string
  messagesToday: number
  speakersToday: number
  messagesThisWeek: number
  speakersThisWeek: number
  /** Inclusive day keys YYYY-MM-DD covering the rolling 7-day window. */
  weekDays: string[]
}

const DAY_TTL_SECONDS = 60 * 60 * 24 * 45
const REBUILD_LOCK_TTL_SECONDS = 120

/** Calendar day key in the given IANA timezone. */
export function calendarDayKey(
  iso: string,
  timeZone: string = ARCHIVE_ACTIVITY_TIMEZONE,
): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return ''
  return new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date)
}

/** Today + previous 6 calendar days (rolling week) in timezone order newest→oldest. */
export function rollingWeekDayKeys(
  now: Date = new Date(),
  timeZone: string = ARCHIVE_ACTIVITY_TIMEZONE,
): string[] {
  const keysOut: string[] = []
  for (let offset = 0; offset < 7; offset += 1) {
    const instant = new Date(now.getTime() - offset * 24 * 60 * 60 * 1000)
    const day = calendarDayKey(instant.toISOString(), timeZone)
    if (day) keysOut.push(day)
  }
  return keysOut
}

/** Pure helper for tests — count messages/speakers in a window from in-memory rows. */
export function summarizeActivityFromMessages(
  messages: ArchiveMessage[],
  options?: { now?: Date; timeZone?: string },
): ArchiveActivityStats {
  const timeZone = options?.timeZone ?? ARCHIVE_ACTIVITY_TIMEZONE
  const weekDays = rollingWeekDayKeys(options?.now ?? new Date(), timeZone)
  const today = weekDays[0] ?? ''
  const weekSet = new Set(weekDays)
  const todaySenders = new Set<string>()
  const weekSenders = new Set<string>()
  let messagesToday = 0
  let messagesThisWeek = 0

  for (const row of messages) {
    const day = calendarDayKey(row.sentAt, timeZone)
    if (!day || !weekSet.has(day)) continue
    messagesThisWeek += 1
    weekSenders.add(row.senderId)
    if (day === today) {
      messagesToday += 1
      todaySenders.add(row.senderId)
    }
  }

  return {
    timeZone,
    today,
    messagesToday,
    speakersToday: todaySenders.size,
    messagesThisWeek,
    speakersThisWeek: weekSenders.size,
    weekDays,
  }
}

/** Bump per-day counters when messages land in the archive (live or backfill). */
export async function recordArchiveActivity(
  listenerId: string,
  messages: ArchiveMessage[],
  timeZone: string = ARCHIVE_ACTIVITY_TIMEZONE,
): Promise<void> {
  if (messages.length === 0) return
  const kv = getKv()
  const byDay = new Map<string, { count: number; senders: Set<string> }>()

  for (const message of messages) {
    const day = calendarDayKey(message.sentAt, timeZone)
    if (!day) continue
    const bucket = byDay.get(day) ?? { count: 0, senders: new Set<string>() }
    bucket.count += 1
    bucket.senders.add(message.senderId)
    byDay.set(day, bucket)
  }

  for (const [day, bucket] of byDay) {
    const countKey = keys.listenerArchiveDayMessages(listenerId, day)
    const senderKey = keys.listenerArchiveDaySenders(listenerId, day)
    const raw = await kv.get(countKey)
    const prior = typeof raw === 'number' ? raw : Number(raw ?? 0)
    const next = (Number.isFinite(prior) ? prior : 0) + bucket.count
    await kv.set(countKey, next, { ex: DAY_TTL_SECONDS })
    for (const sender of bucket.senders) {
      await kv.sadd(senderKey, sender)
    }
    await kv.expire(senderKey, DAY_TTL_SECONDS)
  }
}

async function readDayStats(
  listenerId: string,
  day: string,
): Promise<{ messages: number; speakers: number }> {
  const kv = getKv()
  const raw = await kv.get(keys.listenerArchiveDayMessages(listenerId, day))
  const messages = typeof raw === 'number' ? raw : Number(raw ?? 0)
  const senders = await kv.smembers(keys.listenerArchiveDaySenders(listenerId, day))
  return {
    messages: Number.isFinite(messages) ? messages : 0,
    speakers: senders.length,
  }
}

export type RosterActivityMessage = {
  senderId: string
  sentAt: string
  direction?: 'received' | 'sent'
}

/**
 * Today + rolling 7-day incoming message stats.
 * Prefer day counters → archive rebuild → roster message fallback (WhatsApp / cold counters).
 */
export async function getArchiveActivityStats(
  listenerId: string,
  options?: {
    now?: Date
    timeZone?: string
    /** When archive counters are empty, count received messages on roster cards. */
    rosterFallback?: RosterActivityMessage[]
  },
): Promise<ArchiveActivityStats> {
  const timeZone = options?.timeZone ?? ARCHIVE_ACTIVITY_TIMEZONE
  const weekDays = rollingWeekDayKeys(options?.now ?? new Date(), timeZone)
  const today = weekDays[0] ?? ''

  let messagesToday = 0
  let speakersToday = 0
  let messagesThisWeek = 0
  const weekSenders = new Set<string>()

  for (const day of weekDays) {
    const stats = await readDayStats(listenerId, day)
    messagesThisWeek += stats.messages
    if (day === today) {
      messagesToday = stats.messages
      speakersToday = stats.speakers
    }
    if (stats.speakers > 0) {
      const senders = await getKv().smembers(keys.listenerArchiveDaySenders(listenerId, day))
      for (const sender of senders) weekSenders.add(sender)
    }
  }

  if (messagesThisWeek === 0) {
    const archive = await getMessageArchive(listenerId)
    if (archive && archive.messageCount > 0) {
      const rebuilt = await rebuildRecentActivityCounters(archive, {
        now: options?.now,
        timeZone,
      })
      if (rebuilt && rebuilt.messagesThisWeek > 0) return rebuilt
    }

    if (options?.rosterFallback && options.rosterFallback.length > 0) {
      const fromRoster = summarizeActivityFromMessages(
        options.rosterFallback
          .filter((row) => row.direction !== 'sent')
          .map((row) => ({
            id: `${row.senderId}:${row.sentAt}`,
            senderId: row.senderId,
            senderName: row.senderId,
            text: '·',
            sentAt: row.sentAt,
          })),
        { now: options.now, timeZone },
      )
      if (fromRoster.messagesThisWeek > 0) {
        // Seed day counters from roster so later reads stay cheap.
        await recordArchiveActivity(
          listenerId,
          options.rosterFallback
            .filter((row) => row.direction !== 'sent')
            .map((row) => ({
              id: `${row.senderId}:${row.sentAt}`,
              senderId: row.senderId,
              senderName: row.senderId,
              text: '·',
              sentAt: row.sentAt,
            })),
          timeZone,
        )
        return fromRoster
      }
    }
  }

  return {
    timeZone,
    today,
    messagesToday,
    speakersToday,
    messagesThisWeek,
    speakersThisWeek: weekSenders.size,
    weekDays,
  }
}

/** Scan archive chunks once to seed day counters for the rolling week. */
async function rebuildRecentActivityCounters(
  index: MessageArchiveIndex,
  options?: { now?: Date; timeZone?: string },
): Promise<ArchiveActivityStats | null> {
  const kv = getKv()
  const lockKey = `${keys.listenerMessageArchive(index.listenerId)}:activity-rebuild`
  const locked = await kv.set(lockKey, 1, { nx: true, ex: REBUILD_LOCK_TTL_SECONDS })
  if (!locked) return null

  const timeZone = options?.timeZone ?? ARCHIVE_ACTIVITY_TIMEZONE
  const weekDays = rollingWeekDayKeys(options?.now ?? new Date(), timeZone)
  const weekSet = new Set(weekDays)
  const today = weekDays[0] ?? ''
  const rows: ArchiveMessage[] = []

  // Newest chunk indices first; stop early when a whole chunk is older than the window
  // and we already have some in-window rows (covers live+backfill mix well enough).
  let olderStreak = 0
  for (const chunk of [...index.chunks].reverse()) {
    const chunkRows = await readArchiveChunk(chunk)
    let inWindow = 0
    for (const row of chunkRows) {
      const day = calendarDayKey(row.sentAt, timeZone)
      if (day && weekSet.has(day)) {
        rows.push(row)
        inWindow += 1
      }
    }
    if (inWindow === 0 && chunkRows.length > 0) {
      olderStreak += 1
      if (olderStreak >= 3 && rows.length > 0) break
    } else {
      olderStreak = 0
    }
  }

  if (rows.length > 0) {
    await recordArchiveActivity(index.listenerId, rows, timeZone)
  }

  return summarizeActivityFromMessages(rows, { now: options?.now, timeZone })
}

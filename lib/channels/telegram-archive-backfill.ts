import { Api } from 'teleproto'
import { shouldExcludeChannelRole } from '@/lib/channels/member-roles'
import {
  appendArchiveMessages,
  emptyMessageArchive,
  getMessageArchive,
  saveMessageArchive,
  type ArchiveMessage,
} from '@/lib/channels/message-archive'
import { resolveTelegramMemberCount } from '@/lib/channels/telegram-group-meta'
import { telegramClientFromSession } from '@/lib/channels/telegram-login'
import { createId } from '@/lib/ids'
import { touchTelegramSyncLock } from '@/lib/listeners/telegram-sync-status'
import { logger } from '@/lib/logger'
import { getKv } from '@/lib/kv'
import { getConnection, getMemberByHandle, saveMember } from '@/lib/repos'
import { keys } from '@/lib/repos/keys'
import { nowIso, type Listener } from '@/lib/schemas'

const PAGE_SIZE = 100
/** One serverless/cron pass — resumable via archive.backfill cursor (not a full restart). */
const MAX_PAGES_PER_RUN = 12
/** Cap Redis roster growth; archive still holds everyone. Agent can promote via search. */
const ROSTER_SPEAKER_CAP = 800
const SPEAKER_HISTORY_KEEP = 8
const SPEAKER_UPSERT_CONCURRENCY = 12

export type ArchiveBackfillResult = {
  appended: number
  pages: number
  done: boolean
  archiveMessageCount: number
  groupMemberTotal?: number
  redFlag: boolean
  warning?: string
}

/**
 * Page Telegram history into the blob/JSONL archive (not Redis roster dumps).
 * Speakers are upserted onto a capped lean roster; silent members stay archive-only.
 * Sync always resumes from oldestTelegramId — never restarts from scratch.
 */
export async function backfillTelegramMessageArchive(
  listener: Listener,
): Promise<ArchiveBackfillResult> {
  if (listener.channel !== 'telegram' || !listener.groupId || !listener.connectionId) {
    return { appended: 0, pages: 0, done: true, archiveMessageCount: 0, redFlag: false }
  }

  const connection = await getConnection(listener.connectionId)
  if (!connection?.sessionRef || connection.status !== 'connected') {
    return {
      appended: 0,
      pages: 0,
      done: false,
      archiveMessageCount: 0,
      redFlag: true,
      warning: 'Telegram session is not connected.',
    }
  }

  let index =
    (await getMessageArchive(listener.id)) ??
    emptyMessageArchive({
      listenerId: listener.id,
      workspaceId: listener.workspaceId,
      channel: 'telegram',
      groupId: listener.groupId,
    })

  if (index.backfill.done) {
    return {
      appended: 0,
      pages: 0,
      done: true,
      archiveMessageCount: index.messageCount,
      groupMemberTotal: index.groupMemberTotal,
      redFlag: false,
    }
  }

  const client = await telegramClientFromSession(connection.sessionRef)
  let appended = 0
  let pages = 0
  let redFlag = false
  let warning: string | undefined
  let offsetId = index.backfill.oldestTelegramId ?? 0
  let rosterSize = (await getKv().smembers(keys.listenerMembers(listener.id))).length

  try {
    try {
      const total = await resolveTelegramMemberCount(client, listener.groupId)
      if (typeof total === 'number' && total > 0) {
        index = await saveMessageArchive({ ...index, groupMemberTotal: total })
      }
    } catch {
      // optional
    }

    for (let page = 0; page < MAX_PAGES_PER_RUN; page += 1) {
      await touchTelegramSyncLock(listener.id)

      const batch = await client.getMessages(listener.groupId, {
        limit: PAGE_SIZE,
        ...(offsetId > 0 ? { offsetId } : {}),
      })
      pages += 1
      if (!batch.length) {
        index = await saveMessageArchive({
          ...index,
          backfill: { ...index.backfill, done: true },
        })
        break
      }

      const rows: ArchiveMessage[] = []
      const speakerMeta = new Map<string, { isBot: boolean; name: string }>()
      let oldestInPage = offsetId || Number.MAX_SAFE_INTEGER
      let newestInPage = index.backfill.newestTelegramId ?? 0

      for (const message of batch) {
        if (!(message instanceof Api.Message)) continue
        if (!message.message?.trim()) continue
        const telegramMsgId = Number(message.id)
        if (!Number.isFinite(telegramMsgId)) continue
        oldestInPage = Math.min(oldestInPage, telegramMsgId)
        newestInPage = Math.max(newestInPage, telegramMsgId)
        if (message.out) continue
        const senderId = message.fromId instanceof Api.PeerUser ? String(message.fromId.userId) : null
        if (!senderId) continue
        const sender = message.sender
        const isBot = Boolean(sender instanceof Api.User && sender.bot)
        const senderName =
          sender && sender instanceof Api.User
            ? [sender.firstName, sender.lastName].filter(Boolean).join(' ').trim() ||
              (sender.username ? `@${sender.username}` : senderId)
            : senderId
        speakerMeta.set(senderId, { isBot, name: senderName })
        rows.push({
          id: `tg_${listener.groupId}_${telegramMsgId}`,
          telegramMsgId,
          senderId,
          senderName,
          text: message.message.trim(),
          sentAt: message.date
            ? new Date(message.date * 1000).toISOString()
            : nowIso(),
        })
      }

      const written = await appendArchiveMessages(index, rows)
      index = written.index
      appended += written.appended

      // Promote speakers onto the lean roster (capped). Archive already has full text.
      const bySender = new Map<string, ArchiveMessage[]>()
      for (const row of rows) {
        const list = bySender.get(row.senderId) ?? []
        list.push(row)
        bySender.set(row.senderId, list)
      }
      const senderBatches = [...bySender.entries()]
      for (let i = 0; i < senderBatches.length; i += SPEAKER_UPSERT_CONCURRENCY) {
        const slice = senderBatches.slice(i, i + SPEAKER_UPSERT_CONCURRENCY)
        const results = await Promise.all(
          slice.map(async ([senderId, senderRows]) => {
            const meta = speakerMeta.get(senderId)
            return upsertSpeakerMessages(listener, senderRows, {
              isBot: meta?.isBot === true,
              rosterSize,
              allowCreate: rosterSize < ROSTER_SPEAKER_CAP,
            })
          }),
        )
        for (const result of results) {
          if (result === 'created') rosterSize += 1
        }
      }

      offsetId = oldestInPage
      index = await saveMessageArchive({
        ...index,
        backfill: {
          ...index.backfill,
          oldestTelegramId: offsetId,
          newestTelegramId: newestInPage,
          done: batch.length < PAGE_SIZE,
        },
      })

      if (batch.length < PAGE_SIZE) break
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    redFlag = /FLOOD|RATE|WAIT|AUTH_KEY/i.test(message)
    warning = redFlag
      ? `Telegram rate-limited archive backfill (${message.slice(0, 100)}). Cron will resume later.`
      : message.slice(0, 160)
    index = await saveMessageArchive({
      ...index,
      backfill: { ...index.backfill, lastError: warning },
    })
    logger.warn('telegram.archive', 'backfill failed', {
      listenerId: listener.id,
      error: message,
      redFlag,
    })
  } finally {
    try {
      await client.disconnect()
    } catch {
      // ignore
    }
  }

  logger.info('telegram.archive', 'backfill pass complete', {
    listenerId: listener.id,
    appended,
    pages,
    archiveMessageCount: index.messageCount,
    done: index.backfill.done,
    rosterSize,
  })

  return {
    appended,
    pages,
    done: index.backfill.done,
    archiveMessageCount: index.messageCount,
    groupMemberTotal: index.groupMemberTotal,
    redFlag,
    ...(warning ? { warning } : {}),
  }
}

async function upsertSpeakerMessages(
  listener: Listener,
  rows: ArchiveMessage[],
  options: { isBot: boolean; rosterSize: number; allowCreate: boolean },
): Promise<'created' | 'updated' | 'skipped'> {
  if (rows.length === 0) return 'skipped'
  const newest = rows[rows.length - 1]!
  const role = shouldExcludeChannelRole(
    { isBot: options.isBot },
    { avoidAdmins: listener.avoidAdmins },
  )
  const handle = newest.senderId
  const prior = await getMemberByHandle(listener.id, handle)
  const inbound = rows.map((row) => ({
    id: row.id,
    text: row.text.slice(0, 280),
    time: row.sentAt,
    direction: 'received' as const,
    isLeadSignal: false,
  }))

  if (prior) {
    const known = new Set(prior.messages.map((item) => item.id))
    const fresh = inbound.filter((item) => !known.has(item.id))
    if (fresh.length === 0 && !options.isBot && !role.exclude) return 'updated'
    const blocked = role.exclude || (listener.avoidAdmins !== false && prior.isAdmin)
    await saveMember({
      ...prior,
      isBot: options.isBot || prior.isBot,
      name:
        prior.name && !prior.name.includes('@') && prior.name !== prior.channelUserId
          ? prior.name
          : newest.senderName || prior.name,
      lastActiveAt: newest.sentAt,
      messagesCount: prior.messagesCount + fresh.length,
      lastSnippet: newest.text.slice(0, 280),
      messages: [...prior.messages, ...fresh].slice(-SPEAKER_HISTORY_KEEP),
      needsMindReview: blocked
        ? false
        : prior.status === 'reached-out' || prior.inboxLeadId
          ? prior.needsMindReview
          : true,
      ...(blocked
        ? {
            status: 'excluded' as const,
            aiMindCategory: 'excluded' as const,
            inMind: false,
            reasoning: role.reason || prior.reasoning,
          }
        : {}),
    })
    return 'updated'
  }

  if (!options.allowCreate) return 'skipped'

  const blocked = role.exclude
  await saveMember({
    id: createId('mem'),
    workspaceId: listener.workspaceId,
    listenerId: listener.id,
    channelUserId: handle,
    name: newest.senderName || handle,
    company: '',
    isBot: options.isBot,
    messagesCount: inbound.length,
    lastActiveAt: newest.sentAt,
    status: blocked ? 'excluded' : 'passive',
    aiMindCategory: blocked ? 'excluded' : 'passive',
    aiMindThought: '',
    inMind: false,
    needsMindReview: !blocked,
    lastSnippet: newest.text.slice(0, 280),
    reasoning: blocked
      ? role.reason
      : 'Seen speaking in archived group history.',
    messages: inbound.slice(-SPEAKER_HISTORY_KEEP),
  })
  return 'created'
}

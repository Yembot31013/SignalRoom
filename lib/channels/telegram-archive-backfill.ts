import { Api, type TelegramClient } from 'teleproto'
import { shouldExcludeChannelRole } from '@/lib/channels/member-roles'
import {
  appendArchiveMessages,
  emptyMessageArchive,
  getMessageArchive,
  saveMessageArchive,
  type ArchiveMessage,
  type MessageArchiveIndex,
} from '@/lib/channels/message-archive'
import {
  TELEGRAM_ARCHIVE_BUDGET_MESSAGES,
  filterMessagesNewerThan,
  shouldStopBackfillForBudget,
} from '@/lib/channels/telegram-archive-budget'
import { isTelegramThrottleError } from '@/lib/channels/telegram-errors'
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
/** Forward catch-up pages per sync once strategic backfill is done. */
const MAX_CATCHUP_PAGES_PER_RUN = 2
/** Cap Redis roster growth; archive still holds everyone. Agent can promote via search. */
const ROSTER_SPEAKER_CAP = 800
const SPEAKER_HISTORY_KEEP = 8
const SPEAKER_UPSERT_CONCURRENCY = 12

export type ArchiveBackfillResult = {
  appended: number
  pages: number
  done: boolean
  mode: 'backfill' | 'catchup' | 'idle'
  stopReason?: MessageArchiveIndex['backfill']['stopReason']
  archiveMessageCount: number
  groupMemberTotal?: number
  redFlag: boolean
  warning?: string
  /** Speakers who received brand-new catch-up messages — Mind live-eval candidates. */
  liveEvaluateMemberIds?: string[]
}

/**
 * Strategic Telegram archive:
 * 1) Walk older history newest-first until budget OR end of history (not forever).
 * 2) Once done, cheap forward catch-up of messages newer than newestTelegramId.
 * Speakers stay on a capped lean roster; silent members stay archive-only.
 */
export async function backfillTelegramMessageArchive(
  listener: Listener,
): Promise<ArchiveBackfillResult> {
  if (listener.channel !== 'telegram' || !listener.groupId || !listener.connectionId) {
    return {
      appended: 0,
      pages: 0,
      done: true,
      mode: 'idle',
      archiveMessageCount: 0,
      redFlag: false,
    }
  }

  const connection = await getConnection(listener.connectionId)
  if (!connection?.sessionRef || connection.status !== 'connected') {
    return {
      appended: 0,
      pages: 0,
      done: false,
      mode: 'idle',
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

  const budget =
    index.backfill.budgetMaxMessages ?? TELEGRAM_ARCHIVE_BUDGET_MESSAGES
  if (!index.backfill.budgetMaxMessages) {
    index = await saveMessageArchive({
      ...index,
      backfill: { ...index.backfill, budgetMaxMessages: budget },
    })
  }

  const client = await telegramClientFromSession(connection.sessionRef)
  try {
    try {
      const total = await resolveTelegramMemberCount(client, listener.groupId)
      if (typeof total === 'number' && total > 0) {
        index = await saveMessageArchive({ ...index, groupMemberTotal: total })
      }
    } catch {
      // optional
    }

    if (index.backfill.done) {
      return await catchUpTelegramArchive(listener, client, index)
    }

    return await walkOlderTelegramArchive(listener, client, index, budget)
  } finally {
    try {
      await client.disconnect()
    } catch {
      // ignore
    }
  }
}

async function walkOlderTelegramArchive(
  listener: Listener,
  client: TelegramClient,
  startIndex: MessageArchiveIndex,
  budget: number,
): Promise<ArchiveBackfillResult> {
  let index = startIndex
  let appended = 0
  let pages = 0
  let redFlag = false
  let warning: string | undefined
  let offsetId = index.backfill.oldestTelegramId ?? 0
  let rosterSize = (await getKv().smembers(keys.listenerMembers(listener.id))).length
  let hitEndOfHistory = false

  try {
    for (let page = 0; page < MAX_PAGES_PER_RUN; page += 1) {
      if (shouldStopBackfillForBudget(index.messageCount, budget)) {
        index = await saveMessageArchive({
          ...index,
          backfill: {
            ...index.backfill,
            done: true,
            stopReason: 'budget',
            budgetMaxMessages: budget,
            lastError: undefined,
          },
        })
        break
      }

      await touchTelegramSyncLock(listener.id)

      const batch = await client.getMessages(listener.groupId!, {
        limit: PAGE_SIZE,
        ...(offsetId > 0 ? { offsetId } : {}),
      })
      pages += 1
      if (!batch.length) {
        hitEndOfHistory = true
        index = await saveMessageArchive({
          ...index,
          backfill: {
            ...index.backfill,
            done: true,
            stopReason: 'end_of_history',
            budgetMaxMessages: budget,
          },
        })
        break
      }

      const parsed = parseTelegramBatch(listener.groupId!, batch, {
        oldestSeed: offsetId,
        newestSeed: index.backfill.newestTelegramId ?? 0,
      })
      const written = await appendArchiveMessages(index, parsed.rows)
      index = written.index
      appended += written.appended
      const promoted = await promoteSpeakers(
        listener,
        parsed.rows,
        parsed.speakerMeta,
        rosterSize,
      )
      rosterSize = promoted.rosterSize

      offsetId = parsed.oldestInPage
      const hitShortPage = batch.length < PAGE_SIZE
      const hitBudget = shouldStopBackfillForBudget(index.messageCount, budget)
      hitEndOfHistory = hitShortPage
      index = await saveMessageArchive({
        ...index,
        backfill: {
          ...index.backfill,
          oldestTelegramId: offsetId,
          newestTelegramId: parsed.newestInPage,
          done: hitShortPage || hitBudget,
          stopReason: hitShortPage ? 'end_of_history' : hitBudget ? 'budget' : undefined,
          budgetMaxMessages: budget,
          lastError: undefined,
        },
      })

      if (hitShortPage || hitBudget) break
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    redFlag = isTelegramThrottleError(message)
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
  }

  logger.info('telegram.archive', 'backfill pass complete', {
    listenerId: listener.id,
    appended,
    pages,
    archiveMessageCount: index.messageCount,
    done: index.backfill.done,
    stopReason: index.backfill.stopReason,
    hitEndOfHistory,
    rosterSize,
  })

  return {
    appended,
    pages,
    done: index.backfill.done,
    mode: 'backfill',
    stopReason: index.backfill.stopReason,
    archiveMessageCount: index.messageCount,
    groupMemberTotal: index.groupMemberTotal,
    redFlag,
    ...(warning ? { warning } : {}),
  }
}

/** Cheap tip sync — only messages newer than newestTelegramId. Never re-walk older history. */
async function catchUpTelegramArchive(
  listener: Listener,
  client: TelegramClient,
  startIndex: MessageArchiveIndex,
): Promise<ArchiveBackfillResult> {
  let index = startIndex
  let appended = 0
  let pages = 0
  let redFlag = false
  let warning: string | undefined
  let rosterSize = (await getKv().smembers(keys.listenerMembers(listener.id))).length
  const highWater = index.backfill.newestTelegramId ?? 0
  const liveEvaluateMemberIds: string[] = []

  try {
    for (let page = 0; page < MAX_CATCHUP_PAGES_PER_RUN; page += 1) {
      await touchTelegramSyncLock(listener.id)
      const batch = await client.getMessages(listener.groupId!, {
        limit: PAGE_SIZE,
      })
      pages += 1
      if (!batch.length) break

      const parsed = parseTelegramBatch(listener.groupId!, batch, {
        oldestSeed: Number.MAX_SAFE_INTEGER,
        newestSeed: highWater,
      })
      const fresh = filterMessagesNewerThan(parsed.rows, index.backfill.newestTelegramId)
      if (fresh.length === 0) break

      const written = await appendArchiveMessages(index, fresh)
      index = written.index
      appended += written.appended
      const promoted = await promoteSpeakers(listener, fresh, parsed.speakerMeta, rosterSize, {
        collectLiveEval: true,
      })
      rosterSize = promoted.rosterSize
      liveEvaluateMemberIds.push(...promoted.liveEvaluateMemberIds)

      const newestInFresh = Math.max(
        index.backfill.newestTelegramId ?? 0,
        ...fresh.map((row) => row.telegramMsgId ?? 0),
      )
      index = await saveMessageArchive({
        ...index,
        backfill: {
          ...index.backfill,
          newestTelegramId: newestInFresh,
          done: true,
          stopReason: 'forward_caught_up',
          lastError: undefined,
        },
      })

      // Another page only if this page was full of brand-new ids (busy room).
      if (fresh.length < PAGE_SIZE) break
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    redFlag = isTelegramThrottleError(message)
    warning = redFlag
      ? `Telegram rate-limited archive catch-up (${message.slice(0, 100)}).`
      : message.slice(0, 160)
    index = await saveMessageArchive({
      ...index,
      backfill: { ...index.backfill, lastError: warning },
    })
    logger.warn('telegram.archive', 'catch-up failed', {
      listenerId: listener.id,
      error: message,
      redFlag,
    })
  }

  logger.info('telegram.archive', 'catch-up pass complete', {
    listenerId: listener.id,
    appended,
    pages,
    archiveMessageCount: index.messageCount,
    rosterSize,
  })

  return {
    appended,
    pages,
    done: true,
    mode: 'catchup',
    stopReason: index.backfill.stopReason ?? 'forward_caught_up',
    archiveMessageCount: index.messageCount,
    groupMemberTotal: index.groupMemberTotal,
    redFlag,
    ...(warning ? { warning } : {}),
    ...(liveEvaluateMemberIds.length > 0
      ? { liveEvaluateMemberIds: [...new Set(liveEvaluateMemberIds)] }
      : {}),
  }
}

function parseTelegramBatch(
  groupId: string,
  batch: Awaited<ReturnType<TelegramClient['getMessages']>>,
  seeds: { oldestSeed: number; newestSeed: number },
): {
  rows: ArchiveMessage[]
  speakerMeta: Map<string, { isBot: boolean; name: string }>
  oldestInPage: number
  newestInPage: number
} {
  const rows: ArchiveMessage[] = []
  const speakerMeta = new Map<
    string,
    { isBot: boolean; name: string; accessHash?: string; username?: string }
  >()
  let oldestInPage = seeds.oldestSeed || Number.MAX_SAFE_INTEGER
  let newestInPage = seeds.newestSeed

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
    let accessHash: string | undefined
    let username: string | undefined
    if (sender instanceof Api.User) {
      if (sender.accessHash != null) {
        try {
          accessHash = String(sender.accessHash)
        } catch {
          accessHash = undefined
        }
      }
      if (sender.username) username = `@${sender.username}`
    }
    const priorMeta = speakerMeta.get(senderId)
    speakerMeta.set(senderId, {
      isBot: isBot || priorMeta?.isBot === true,
      name: senderName || priorMeta?.name || senderId,
      ...(accessHash || priorMeta?.accessHash
        ? { accessHash: accessHash || priorMeta?.accessHash }
        : {}),
      ...(username || priorMeta?.username
        ? { username: username || priorMeta?.username }
        : {}),
    })
    rows.push({
      id: `tg_${groupId}_${telegramMsgId}`,
      telegramMsgId,
      senderId,
      senderName,
      text: message.message.trim(),
      sentAt: message.date ? new Date(message.date * 1000).toISOString() : nowIso(),
    })
  }

  return { rows, speakerMeta, oldestInPage, newestInPage }
}

async function promoteSpeakers(
  listener: Listener,
  rows: ArchiveMessage[],
  speakerMeta: Map<
    string,
    { isBot: boolean; name: string; accessHash?: string; username?: string }
  >,
  rosterSize: number,
  options?: { collectLiveEval?: boolean },
): Promise<{ rosterSize: number; liveEvaluateMemberIds: string[] }> {
  const bySender = new Map<string, ArchiveMessage[]>()
  for (const row of rows) {
    const list = bySender.get(row.senderId) ?? []
    list.push(row)
    bySender.set(row.senderId, list)
  }
  let nextSize = rosterSize
  const liveEvaluateMemberIds: string[] = []
  const senderBatches = [...bySender.entries()]
  for (let i = 0; i < senderBatches.length; i += SPEAKER_UPSERT_CONCURRENCY) {
    const slice = senderBatches.slice(i, i + SPEAKER_UPSERT_CONCURRENCY)
    const results = await Promise.all(
      slice.map(async ([senderId, senderRows]) => {
        const meta = speakerMeta.get(senderId)
        return upsertSpeakerMessages(listener, senderRows, {
          isBot: meta?.isBot === true,
          rosterSize: nextSize,
          allowCreate: nextSize < ROSTER_SPEAKER_CAP,
          ...(meta?.accessHash ? { accessHash: meta.accessHash } : {}),
          ...(meta?.username ? { username: meta.username } : {}),
        })
      }),
    )
    for (const result of results) {
      if (result.outcome === 'created') nextSize += 1
      if (
        options?.collectLiveEval &&
        result.hadFresh &&
        result.memberId &&
        !result.blocked
      ) {
        liveEvaluateMemberIds.push(result.memberId)
      }
    }
  }
  return { rosterSize: nextSize, liveEvaluateMemberIds }
}

async function upsertSpeakerMessages(
  listener: Listener,
  rows: ArchiveMessage[],
  options: {
    isBot: boolean
    rosterSize: number
    allowCreate: boolean
    accessHash?: string
    username?: string
  },
): Promise<{
  outcome: 'created' | 'updated' | 'skipped'
  memberId?: string
  hadFresh: boolean
  blocked: boolean
}> {
  if (rows.length === 0) {
    return { outcome: 'skipped', hadFresh: false, blocked: false }
  }
  const newest = rows[rows.length - 1]!
  const handle = newest.senderId
  const prior = await getMemberByHandle(listener.id, handle)
  const displayName = newest.senderName || prior?.name || handle
  const role = shouldExcludeChannelRole(
    {
      isBot: options.isBot,
      isAdmin: prior?.isAdmin,
      displayName,
      handle,
    },
    { avoidAdmins: listener.avoidAdmins, groupName: listener.name },
  )
  const inbound = rows.map((row) => ({
    id: row.id,
    text: row.text.slice(0, 280),
    time: row.sentAt,
    direction: 'received' as const,
    isLeadSignal: false,
  }))
  const accessHash = options.accessHash || prior?.telegramAccessHash

  if (prior) {
    const known = new Set(prior.messages.map((item) => item.id))
    const fresh = inbound.filter((item) => !known.has(item.id))
    const hashOnlyUpdate =
      fresh.length === 0 &&
      !options.isBot &&
      !role.exclude &&
      Boolean(accessHash && accessHash !== prior.telegramAccessHash)
    if (fresh.length === 0 && !options.isBot && !role.exclude && !hashOnlyUpdate) {
      return {
        outcome: 'updated',
        memberId: prior.id,
        hadFresh: false,
        blocked: false,
      }
    }
    const blocked =
      role.exclude === true || (listener.avoidAdmins !== false && prior.isAdmin === true)
    await saveMember({
      ...prior,
      isBot: options.isBot || prior.isBot,
      name:
        prior.name && !prior.name.includes('@') && prior.name !== prior.channelUserId
          ? prior.name
          : newest.senderName || prior.name,
      ...(accessHash ? { telegramAccessHash: accessHash } : {}),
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
    return {
      outcome: 'updated',
      memberId: prior.id,
      hadFresh: fresh.length > 0,
      blocked,
    }
  }

  if (!options.allowCreate) {
    return { outcome: 'skipped', hadFresh: false, blocked: false }
  }

  const blocked = role.exclude === true
  const memberId = createId('mem')
  await saveMember({
    id: memberId,
    workspaceId: listener.workspaceId,
    listenerId: listener.id,
    channelUserId: handle,
    name: newest.senderName || handle,
    company: '',
    isBot: options.isBot,
    ...(accessHash ? { telegramAccessHash: accessHash } : {}),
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
  return {
    outcome: 'created',
    memberId,
    hadFresh: inbound.length > 0,
    blocked,
  }
}

import { shouldExcludeChannelRole } from '@/lib/channels/member-roles'
import { backfillTelegramMessageArchive } from '@/lib/channels/telegram-archive-backfill'
import { isTelegramThrottleError } from '@/lib/channels/telegram-errors'
import {
  listTelegramParticipants,
  listTelegramPrivilegedParticipants,
} from '@/lib/channels/telegram-sync'
import { telegramClientFromSession } from '@/lib/channels/telegram-login'
import { jidToHandle } from '@/lib/channels/wassender-parse'
import { createId } from '@/lib/ids'
import {
  dequeueArchiveBackfill,
  enqueueArchiveBackfill,
} from '@/lib/listeners/archive-backfill-queue'
import { logger } from '@/lib/logger'
import { getConnection, getMemberByHandle, saveMember } from '@/lib/repos'
import { nowIso, type Listener } from '@/lib/schemas'
import {
  acquireTelegramSyncLock,
  releaseTelegramSyncLock,
  setTelegramSyncStatus,
} from '@/lib/listeners/telegram-sync-status'
import { afterTelegramSyncMindWork } from '@/lib/listeners/telegram-mind-pipeline'

/** Lean participant sample for names — full group lives in the message archive. */
const DEFAULT_PARTICIPANT_LIMIT = 80

export type SyncRosterResult = {
  skipped: boolean
  participantsUpserted: number
  messagesIngested: number
  duplicatesSkipped: number
  archiveMessageCount: number
  groupMemberTotal?: number
  backfillDone: boolean
  redFlag: boolean
  warning?: string
}

/**
 * Telegram sync strategy (scale-safe):
 * 1) Page history into blob/JSONL archive (searchable, resumable cursor — never restart)
 * 2) Promote speakers onto a capped lean roster (not 100k silent members)
 * 3) Mark admins/bots/owners excluded; light participant sample for names
 * 4) Unfinished backfill stays on a cron queue so tab close does not stop progress
 */
export async function syncListenerChannelRoster(
  listener: Listener,
  options?: {
    participantLimit?: number
    archiveOnly?: boolean
    /** Caller already holds the sync lock (e.g. manual Sync API). */
    alreadyLocked?: boolean
  },
): Promise<SyncRosterResult> {
  const empty: SyncRosterResult = {
    skipped: true,
    participantsUpserted: 0,
    messagesIngested: 0,
    duplicatesSkipped: 0,
    archiveMessageCount: 0,
    backfillDone: false,
    redFlag: false,
  }
  if (listener.channel !== 'telegram' || !listener.groupId || !listener.connectionId) {
    if (options?.alreadyLocked) {
      await releaseTelegramSyncLock(listener.id)
    }
    return empty
  }

  if (!options?.alreadyLocked) {
    const locked = await acquireTelegramSyncLock(listener.id)
    if (!locked) {
      logger.debug('telegram.sync', 'skip — sync already running', { listenerId: listener.id })
      return empty
    }
  }

  let participantsUpserted = 0
  let messagesIngested = 0
  let archiveMessageCount = 0
  let groupMemberTotal: number | undefined
  let backfillDone = false
  let redFlag = false
  let warning: string | undefined
  let liveEvaluateMemberIds: string[] = []

  try {
    await setTelegramSyncStatus(listener.id, {
      state: 'running',
      warning: 'Syncing message archive…',
      redFlag: false,
    })
    await enqueueArchiveBackfill(listener.id)

    const archive = await backfillTelegramMessageArchive(listener)
    messagesIngested = archive.appended
    archiveMessageCount = archive.archiveMessageCount
    groupMemberTotal = archive.groupMemberTotal
    backfillDone = archive.done
    liveEvaluateMemberIds = archive.liveEvaluateMemberIds ?? []
    if (archive.redFlag) {
      redFlag = true
      warning = archive.warning
    }

    if (!options?.archiveOnly && listener.connectionId) {
      const connection = await getConnection(listener.connectionId)
      if (connection?.sessionRef && connection.status === 'connected') {
        const client = await telegramClientFromSession(connection.sessionRef)
        try {
          const privileged = await listTelegramPrivilegedParticipants(client, listener.groupId)
          for (const participant of privileged) {
            await upsertParticipant(listener, participant)
            participantsUpserted += 1
          }

          const participants = await listTelegramParticipants(client, listener.groupId, {
            limit: Math.min(options?.participantLimit ?? DEFAULT_PARTICIPANT_LIMIT, 150),
          })
          for (const participant of participants) {
            await upsertParticipant(listener, participant)
            participantsUpserted += 1
          }
        } finally {
          try {
            await client.disconnect()
          } catch {
            // ignore
          }
        }
      }
    }

    if (backfillDone) {
      await dequeueArchiveBackfill(listener.id)
    } else {
      await enqueueArchiveBackfill(listener.id)
    }

    await setTelegramSyncStatus(listener.id, {
      state: redFlag ? 'throttled' : 'ok',
      participantsUpserted,
      messagesIngested,
      duplicatesSkipped: 0,
      redFlag,
      ...(warning
        ? { warning }
        : !backfillDone
          ? {
              warning: `Archive backfill in progress (${archiveMessageCount.toLocaleString()} messages stored). Cron continues even if you close this tab — or click Sync archive again.`,
            }
          : {}),
    })

    logger.info('telegram.sync', 'sync complete', {
      listenerId: listener.id,
      participantsUpserted,
      messagesIngested,
      archiveMessageCount,
      groupMemberTotal,
      backfillDone,
    })
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    redFlag = isTelegramThrottleError(message)
    warning = message.slice(0, 180)
    await enqueueArchiveBackfill(listener.id)
    await setTelegramSyncStatus(listener.id, {
      state: redFlag ? 'throttled' : 'error',
      participantsUpserted,
      messagesIngested,
      redFlag,
      warning,
    })
    logger.warn('telegram.sync', 'sync failed', { listenerId: listener.id, error: message })
  } finally {
    await releaseTelegramSyncLock(listener.id)
  }

  // Mind work runs after the sync lock is released (LLM hunt/eval must not block Syncing…).
  if (!redFlag || archiveMessageCount > 0) {
    await afterTelegramSyncMindWork({
      listener,
      archiveMessageCount,
      messagesIngested,
      backfillDone,
      liveEvaluateMemberIds,
    }).catch((error) => {
      logger.warn('telegram.sync', 'mind pipeline after sync failed', {
        listenerId: listener.id,
        error: error instanceof Error ? error.message : String(error),
      })
    })
  }

  return {
    skipped: false,
    participantsUpserted,
    messagesIngested,
    duplicatesSkipped: 0,
    archiveMessageCount,
    groupMemberTotal,
    backfillDone,
    redFlag,
    ...(warning ? { warning } : {}),
  }
}

async function upsertParticipant(
  listener: Listener,
  participant: {
    id: string
    name: string
    handle?: string
    isAdmin?: boolean
    isBot?: boolean
    accessHash?: string
  },
): Promise<void> {
  const handle = jidToHandle(participant.handle ?? participant.id)
  const prior = await getMemberByHandle(listener.id, handle)
  const isAdmin = Boolean(participant.isAdmin)
  const isBot = Boolean(participant.isBot)
  const role = shouldExcludeChannelRole(
    {
      isAdmin,
      isBot,
      displayName: participant.name || prior?.name || handle,
      handle,
    },
    { avoidAdmins: listener.avoidAdmins, groupName: listener.name },
  )
  const blocked = role.exclude
  const accessHash = participant.accessHash || prior?.telegramAccessHash

  if (prior) {
    await saveMember({
      ...prior,
      isAdmin,
      isBot,
      name:
        prior.name && !prior.name.includes('@') && prior.name !== prior.channelUserId
          ? prior.name
          : participant.name || prior.name,
      ...(accessHash ? { telegramAccessHash: accessHash } : {}),
      ...(blocked
        ? {
            status: 'excluded' as const,
            aiMindCategory: 'excluded' as const,
            inMind: false,
            needsMindReview: false,
            reasoning: role.reason,
          }
        : {}),
    })
    return
  }

  const rawName = (participant.name || '').trim()
  const displayName =
    !rawName || rawName.includes('@') || rawName === participant.id ? handle : rawName
  await saveMember({
    id: createId('mem'),
    workspaceId: listener.workspaceId,
    listenerId: listener.id,
    channelUserId: handle,
    name: displayName,
    company: '',
    isAdmin,
    isBot,
    ...(accessHash ? { telegramAccessHash: accessHash } : {}),
    messagesCount: 0,
    lastActiveAt: nowIso(),
    status: blocked ? 'excluded' : 'passive',
    aiMindCategory: blocked ? 'excluded' : 'passive',
    aiMindThought: '',
    inMind: false,
    lastSnippet: '',
    reasoning: blocked
      ? role.reason
      : 'Roster sample — full history is in the message archive.',
    messages: [],
  })
}

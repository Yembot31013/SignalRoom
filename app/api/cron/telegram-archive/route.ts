import { errorResponse, ok } from '@/lib/errors'
import {
  dequeueArchiveBackfill,
  listArchiveBackfillQueue,
} from '@/lib/listeners/archive-backfill-queue'
import { syncListenerChannelRoster } from '@/lib/listeners/sync-channel-roster'
import { maybeAutoStartTelegramHunt } from '@/lib/listeners/telegram-mind-pipeline'
import { resolveTelegramSyncStatus } from '@/lib/listeners/telegram-sync-status'
import { logger } from '@/lib/logger'
import { getListener } from '@/lib/repos'
import { getMessageArchive } from '@/lib/channels/message-archive'
import { explainCronAuthDecision } from '@/lib/schedule/cron-trace'

const SCOPE = 'cron.telegram-archive'
/** Cap per tick so one cron invocation stays within serverless limits. */
const MAX_LISTENERS_PER_TICK = 2

/**
 * Durable archive backfill — continues even when the browser tab is closed.
 * Drains listeners queued with unfinished Telegram history sync.
 */
export async function GET(request: Request): Promise<Response> {
  const requestId = crypto.randomUUID().slice(0, 8)
  const startedAt = Date.now()

  try {
    const secret = process.env.CRON_SECRET?.trim()
    const auth = request.headers.get('authorization') || ''
    const authorized = !secret || auth === `Bearer ${secret}`

    logger.info(
      SCOPE,
      explainCronAuthDecision({
        secretConfigured: Boolean(secret),
        authorized,
        hasAuthHeader: Boolean(auth),
      }),
      { requestId },
    )

    if (!authorized) {
      return new Response('Unauthorized', { status: 401 })
    }

    const queue = await listArchiveBackfillQueue()
    const results: Array<{
      listenerId: string
      skipped: boolean
      archiveMessageCount: number
      backfillDone: boolean
      redFlag: boolean
    }> = []

    for (const listenerId of queue.slice(0, MAX_LISTENERS_PER_TICK)) {
      const listener = await getListener(listenerId)
      if (!listener || listener.channel !== 'telegram') {
        await dequeueArchiveBackfill(listenerId)
        continue
      }

      const archive = await getMessageArchive(listenerId)
      if (archive?.backfill.done) {
        await dequeueArchiveBackfill(listenerId)
        await maybeAutoStartTelegramHunt(listener).catch(() => undefined)
        results.push({
          listenerId,
          skipped: true,
          archiveMessageCount: archive.messageCount,
          backfillDone: true,
          redFlag: false,
        })
        continue
      }

      // Clear stale "running" so a dead serverless pass does not block cron forever.
      await resolveTelegramSyncStatus(listenerId)

      const sync = await syncListenerChannelRoster(listener, {
        participantLimit: 40,
        archiveOnly: false,
      })
      // Safety net: sync already runs afterTelegramSyncMindWork; re-try auto-hunt if
      // archive was marked done without a hunt (e.g. prior pass skipped).
      if (!sync.skipped && sync.archiveMessageCount > 0) {
        await maybeAutoStartTelegramHunt(listener).catch(() => undefined)
      }
      results.push({
        listenerId,
        skipped: sync.skipped,
        archiveMessageCount: sync.archiveMessageCount,
        backfillDone: sync.backfillDone,
        redFlag: sync.redFlag,
      })
    }

    logger.info(SCOPE, `tick complete requestId=${requestId}`, {
      requestId,
      queued: queue.length,
      processed: results.length,
      wallClockMs: Date.now() - startedAt,
      results,
    })

    return ok({ requestId, queued: queue.length, results })
  } catch (error) {
    logger.error(SCOPE, `FAILED requestId=${requestId}`, {
      requestId,
      error: error instanceof Error ? error.message : String(error),
    })
    return errorResponse(error)
  }
}

export async function POST(request: Request): Promise<Response> {
  return GET(request)
}

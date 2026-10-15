import { evaluateLiveGroupSpeaker } from '@/lib/channels/live-member-evaluate'
import type { IngestResult } from '@/lib/channels/inbound'
import { refreshQueuedReplyOnInbound } from '@/lib/leads/refresh-queued-reply'
import { logger } from '@/lib/logger'

const SCOPE = 'webhook.after'

/**
 * Background work that must NOT block the Wasender/Telegram webhook ACK.
 * Call from the route with Next.js `after(() => runWebhookAfterWork(result))`.
 *
 * Why not bare `void promise`? On Vercel the isolate can freeze as soon as the
 * response is sent — `after()` / waitUntil keeps the work alive until it finishes.
 * QStash is unnecessary here unless we need cross-region retries at scale.
 */
export async function runWebhookAfterWork(result: IngestResult): Promise<void> {
  const memberIds = result.pendingLiveEvaluateMemberIds ?? []
  const leadId = result.pendingQueuedReplyRefreshLeadId

  if (memberIds.length === 0 && !leadId) return

  const tasks: Array<Promise<unknown>> = []

  for (const memberId of memberIds) {
    tasks.push(
      evaluateLiveGroupSpeaker(memberId).catch((error) => {
        logger.warn(SCOPE, 'live evaluate failed', {
          memberId,
          error: error instanceof Error ? error.message : String(error),
        })
      }),
    )
  }

  if (leadId) {
    tasks.push(
      refreshQueuedReplyOnInbound(leadId).catch((error) => {
        logger.error(SCOPE, 'queued-reply refresh failed', {
          leadId,
          error: error instanceof Error ? error.message : String(error),
        })
      }),
    )
  }

  await Promise.all(tasks)
  logger.info(SCOPE, 'background webhook work finished', {
    liveEvaluateCount: memberIds.length,
    queuedReplyRefresh: Boolean(leadId),
  })
}

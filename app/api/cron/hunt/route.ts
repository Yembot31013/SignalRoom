import { errorResponse, ok } from '@/lib/errors'
import { processHuntJobsTick } from '@/lib/hunt/background-hunt'
import { processTelegramMindPipelineTick } from '@/lib/listeners/telegram-mind-pipeline'
import { processWhatsAppMindPipelineTick } from '@/lib/listeners/whatsapp-mind-pipeline'
import { logger } from '@/lib/logger'
import { explainCronAuthDecision } from '@/lib/schedule/cron-trace'

const SCOPE = 'cron.hunt'

/**
 * Drain background Mind hunts: keyword candidates → evaluate → auto-add should-reach.
 * Secure with CRON_SECRET (Authorization: Bearer …) when set.
 */
export async function GET(request: Request): Promise<Response> {
  const requestId = crypto.randomUUID().slice(0, 8)
  const startedAt = Date.now()

  try {
    const secret = process.env.CRON_SECRET?.trim()
    const auth = request.headers.get('authorization') || ''
    const hasAuthHeader = Boolean(auth)
    const authorized = !secret || auth === `Bearer ${secret}`

    logger.info(
      SCOPE,
      explainCronAuthDecision({
        secretConfigured: Boolean(secret),
        authorized,
        hasAuthHeader,
      }),
      { requestId, hasAuthHeader, secretConfigured: Boolean(secret) },
    )

    if (!authorized) {
      return new Response('Unauthorized', { status: 401 })
    }

    const result = await processHuntJobsTick()
    const tgMind = await processTelegramMindPipelineTick()
    const waMind = await processWhatsAppMindPipelineTick()

    logger.info(
      SCOPE,
      `Cron COMPLETED — requestId=${requestId} in ${Date.now() - startedAt}ms. jobs=${result.jobsProcessed}; evaluated=${result.evaluated}; added=${result.addedToMind}; skipped=${result.skipped}; done=${result.doneJobs}; tgMindListeners=${tgMind.listenersProcessed}; tgMindAdded=${tgMind.addedToMind}; waMindListeners=${waMind.listenersProcessed}; waMindAdded=${waMind.addedToMind}.`,
      {
        requestId,
        wallClockMs: Date.now() - startedAt,
        ...result,
        tgMind,
        waMind,
      },
    )

    return ok({ requestId, ...result, tgMind, waMind })
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    logger.error(
      SCOPE,
      `Cron FAILED — requestId=${requestId}; error="${message}".`,
      {
        requestId,
        durationMs: Date.now() - startedAt,
        error: message,
        stack: error instanceof Error ? error.stack : undefined,
      },
    )
    return errorResponse(error)
  }
}

export async function POST(request: Request): Promise<Response> {
  return GET(request)
}

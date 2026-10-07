import { errorResponse, ok } from '@/lib/errors'
import { logger } from '@/lib/logger'
import { explainCronAuthDecision } from '@/lib/schedule/cron-trace'
import { flushDueSends } from '@/lib/schedule/flush-due-sends'

const SCOPE = 'cron.sends'

/**
 * Safety net: flush orphan queued sends (no workflow) and start workflows
 * for quiet threads that never got one. Primary path is outreachLeadWorkflow.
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

    logger.info(
      SCOPE,
      `Cron ACCEPTED — requestId=${requestId}. Running orphan flush + quiet safety net…`,
      { requestId, method: request.method, url: request.url },
    )

    const result = await flushDueSends(50)

    logger.info(
      SCOPE,
      `Cron COMPLETED — requestId=${requestId} in ${Date.now() - startedAt}ms. sent=${result.sent}; cancelled=${result.cancelled}; failed=${result.failed}; missing=${result.missing}; skippedOwnedByWorkflow=${result.skippedWithWorkflow}; quietWorkflowsStarted=${result.workflowsStarted}.`,
      {
        requestId,
        wallClockMs: Date.now() - startedAt,
        ...result,
      },
    )

    return ok({ requestId, ...result })
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    logger.error(
      SCOPE,
      `Cron FAILED — unexpected error before done. requestId=${requestId}; error="${message}". Queue was not fully flushed this tick.`,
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

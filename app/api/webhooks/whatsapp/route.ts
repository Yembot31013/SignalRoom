import { after } from 'next/server'
import { ensureChannelAdapters, getChannelAdapter } from '@/lib/channels'
import { ingestWebhookEvent } from '@/lib/channels/inbound'
import { runWebhookAfterWork } from '@/lib/channels/webhook-after'
import {
  buildWebhookRequestTrace,
  explainIngestDecision,
  explainJsonParseDecision,
  explainParseDecision,
  explainSignatureDecision,
  logWassenderRawBody,
  logWebhookRequestHit,
} from '@/lib/channels/webhook-trace'
import { errorResponse, ok } from '@/lib/errors'
import { logger } from '@/lib/logger'
import { whatsappWebhookPath } from '@/lib/http/public-origin'

export async function GET(): Promise<Response> {
  return ok({
    ok: true,
    path: whatsappWebhookPath(),
    hint: 'Paste https://<this-app-host>/api/webhooks/whatsapp into Wasender. APP_URL is this app origin, not Wasender.',
  })
}

export async function POST(request: Request): Promise<Response> {
  const started = Date.now()
  const requestTrace = buildWebhookRequestTrace(request)
  logWebhookRequestHit('webhook.whatsapp', requestTrace)

  try {
    const raw = await request.text()
    logWassenderRawBody('webhook.whatsapp', raw)

    ensureChannelAdapters()
    const adapter = getChannelAdapter('whatsapp')
    const hasSignature = Boolean(request.headers.get('x-webhook-signature'))
    const trusted = await adapter.verifyWebhook(request.headers, raw)
    logger.info('webhook.whatsapp', explainSignatureDecision(trusted, hasSignature), {
      trusted,
      hasSignature,
    })
    if (!trusted) {
      return Response.json(
        { success: false, data: null, error: 'Invalid webhook signature.', code: 'unauthorized' },
        { status: 401 },
      )
    }

    let payload: unknown = null
    try {
      payload = raw ? JSON.parse(raw) : null
      logger.info('webhook.whatsapp', explainJsonParseDecision(true))
    } catch {
      logger.warn('webhook.whatsapp', explainJsonParseDecision(false), { bytes: raw.length })
      return Response.json(
        { success: false, data: null, error: 'Invalid JSON.', code: 'validation' },
        { status: 400 },
      )
    }

    const eventHint =
      payload && typeof payload === 'object' && 'event' in payload
        ? String((payload as { event?: unknown }).event ?? '')
        : 'unknown'
    logger.info(
      'webhook.whatsapp',
      `Wasender event field = "${eventHint || 'unknown'}". Classifying payload…`,
    )

    const parsed = await adapter.parseWebhook(payload)
    const parseDecision = explainParseDecision(payload, parsed)
    logger.info('webhook.whatsapp', parseDecision.statement, {
      event: eventHint || 'unknown',
      reason: parseDecision.reason,
      parsed: Boolean(parsed),
    })

    if (!parsed) {
      logger.info('webhook.whatsapp', `Finished ignored in ${Date.now() - started}ms.`, {
        path: requestTrace.path,
        reason: parseDecision.reason,
        ms: Date.now() - started,
      })
      return ok({ received: true, ignored: true, reason: parseDecision.reason })
    }

    const result = await ingestWebhookEvent('whatsapp', parsed)
    const hasAfterWork = Boolean(
      result.pendingLiveEvaluateMemberIds?.length || result.pendingQueuedReplyRefreshLeadId,
    )
    if (hasAfterWork) {
      after(() => {
        void runWebhookAfterWork(result)
      })
    }
    logger.info('webhook.whatsapp', explainIngestDecision(result), {
      event: eventHint || parsed.kind,
      kind: parsed.kind,
      accepted: result.accepted,
      duplicate: Boolean(result.duplicate),
      ignored: Boolean(result.ignored),
      reason: result.reason,
      path: requestTrace.path,
      ms: Date.now() - started,
      afterWork: hasAfterWork,
    })
    logger.info(
      'webhook.whatsapp',
      `Finished ${result.accepted ? 'accepted' : 'not accepted'} in ${Date.now() - started}ms.`,
    )
    return ok({
      received: true,
      accepted: result.accepted,
      duplicate: result.duplicate,
      ignored: result.ignored,
      reason: result.reason,
    })
  } catch (error) {
    logger.error('webhook.whatsapp', 'Handler FAILED — unexpected error before done.', {
      path: requestTrace.path,
      error: error instanceof Error ? error.message : 'unknown',
      ms: Date.now() - started,
    })
    return errorResponse(error)
  }
}

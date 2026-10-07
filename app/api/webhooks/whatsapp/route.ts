import { ensureChannelAdapters, getChannelAdapter } from '@/lib/channels'
import { ingestWebhookEvent } from '@/lib/channels/inbound'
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
  try {
    const raw = await request.text()
    ensureChannelAdapters()
    const adapter = getChannelAdapter('whatsapp')
    const trusted = await adapter.verifyWebhook(request.headers, raw)
    if (!trusted) {
      logger.warn('webhook.whatsapp', 'reject — invalid signature', {
        bytes: raw.length,
        hasSignature: Boolean(request.headers.get('x-webhook-signature')),
      })
      return Response.json(
        { success: false, data: null, error: 'Invalid webhook signature.', code: 'unauthorized' },
        { status: 401 },
      )
    }
    let payload: unknown = null
    try {
      payload = raw ? JSON.parse(raw) : null
    } catch {
      logger.warn('webhook.whatsapp', 'reject — invalid JSON', { bytes: raw.length })
      return Response.json(
        { success: false, data: null, error: 'Invalid JSON.', code: 'validation' },
        { status: 400 },
      )
    }
    const eventHint =
      payload && typeof payload === 'object' && 'event' in payload
        ? String((payload as { event?: unknown }).event ?? '')
        : undefined
    const parsed = await adapter.parseWebhook(payload)
    if (!parsed) {
      logger.info('webhook.whatsapp', 'ignored — unhandled or empty event', {
        event: eventHint || 'unknown',
        bytes: raw.length,
        ms: Date.now() - started,
      })
      return ok({ received: true, ignored: true, reason: 'unhandled_event' })
    }
    const result = await ingestWebhookEvent('whatsapp', parsed)
    logger.info('webhook.whatsapp', 'handled', {
      event: eventHint || parsed.kind,
      kind: parsed.kind,
      accepted: result.accepted,
      duplicate: Boolean(result.duplicate),
      ignored: Boolean(result.ignored),
      reason: result.reason,
      ms: Date.now() - started,
    })
    return ok({ received: true, ...result })
  } catch (error) {
    logger.error('webhook.whatsapp', 'handler failed', {
      error: error instanceof Error ? error.message : 'unknown',
      ms: Date.now() - started,
    })
    return errorResponse(error)
  }
}

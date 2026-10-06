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
  try {
    const raw = await request.text()
    ensureChannelAdapters()
    const adapter = getChannelAdapter('whatsapp')
    const trusted = await adapter.verifyWebhook(request.headers, raw)
    if (!trusted) {
      return Response.json(
        { success: false, data: null, error: 'Invalid webhook signature.', code: 'unauthorized' },
        { status: 401 },
      )
    }
    let payload: unknown = null
    try {
      payload = raw ? JSON.parse(raw) : null
    } catch {
      return Response.json(
        { success: false, data: null, error: 'Invalid JSON.', code: 'validation' },
        { status: 400 },
      )
    }
    const parsed = await adapter.parseWebhook(payload)
    if (!parsed) {
      return ok({ received: true, ignored: true })
    }
    const result = await ingestWebhookEvent('whatsapp', parsed)
    return ok({ received: true, ...result })
  } catch (error) {
    logger.error('webhook.whatsapp', 'handler failed', {
      error: error instanceof Error ? error.message : 'unknown',
    })
    return errorResponse(error)
  }
}

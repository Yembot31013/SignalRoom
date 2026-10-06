import { z } from 'zod'
import { requireUserId } from '@/lib/auth/session'
import { ensureChannelAdapters, getChannelAdapter } from '@/lib/channels'
import { errorResponse, ok } from '@/lib/errors'
import { whatsappWebhookPath, whatsappWebhookUrl } from '@/lib/http/public-origin'
import { requireCurrentWorkspace } from '@/lib/workspace/current'

const channelParam = z.enum(['whatsapp', 'telegram'])

export async function GET(
  request: Request,
  context: { params: Promise<{ channel: string }> },
): Promise<Response> {
  try {
    const userId = await requireUserId()
    const workspace = await requireCurrentWorkspace(userId)
    const { channel: raw } = await context.params
    const parsed = channelParam.safeParse(raw)
    if (!parsed.success) {
      return Response.json(
        { success: false, data: null, error: 'Unknown channel.', code: 'validation' },
        { status: 400 },
      )
    }
    const channel = parsed.data
    ensureChannelAdapters()
    const adapter = getChannelAdapter(channel)
    const status = await adapter.getConnectionStatus(workspace.id)
    return ok({
      channel,
      status,
      ...(channel === 'whatsapp'
        ? {
            webhookUrl: whatsappWebhookUrl(process.env, request),
            webhookPath: whatsappWebhookPath(),
          }
        : {}),
    })
  } catch (error) {
    return errorResponse(error)
  }
}

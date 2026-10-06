import { z } from 'zod'
import { requireUserId } from '@/lib/auth/session'
import { ensureChannelAdapters, getChannelAdapter } from '@/lib/channels'
import { errorResponse, ok } from '@/lib/errors'
import { requireCurrentWorkspace } from '@/lib/workspace/current'

const channelParam = z.enum(['whatsapp', 'telegram'])
const bodySchema = z.object({
  action: z.enum(['start', 'continue']),
  phone: z.string().optional(),
  connectionId: z.string().optional(),
  code: z.string().optional(),
  password: z.string().optional(),
})

export async function POST(
  request: Request,
  context: { params: Promise<{ channel: string }> },
): Promise<Response> {
  try {
    const userId = await requireUserId()
    const workspace = await requireCurrentWorkspace(userId)
    const { channel: raw } = await context.params
    const parsedChannel = channelParam.safeParse(raw)
    if (!parsedChannel.success) {
      return Response.json(
        { success: false, data: null, error: 'Unknown channel.', code: 'validation' },
        { status: 400 },
      )
    }
    const channel = parsedChannel.data
    const parsed = bodySchema.safeParse(await request.json())
    if (!parsed.success) {
      return Response.json(
        { success: false, data: null, error: 'Invalid connect payload.', code: 'validation' },
        { status: 400 },
      )
    }
    ensureChannelAdapters()
    const adapter = getChannelAdapter(channel)
    if (parsed.data.action === 'start') {
      const result = await adapter.startConnect({
        workspaceId: workspace.id,
        ...(parsed.data.phone ? { phone: parsed.data.phone } : {}),
      })
      return ok(result)
    }
    if (!parsed.data.connectionId) {
      return Response.json(
        { success: false, data: null, error: 'connectionId is required.', code: 'validation' },
        { status: 400 },
      )
    }
    const result = await adapter.continueConnect({
      connectionId: parsed.data.connectionId,
      ...(parsed.data.code ? { code: parsed.data.code } : {}),
      ...(parsed.data.password ? { password: parsed.data.password } : {}),
    })
    return ok(result)
  } catch (error) {
    return errorResponse(error)
  }
}

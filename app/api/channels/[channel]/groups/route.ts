import { z } from 'zod'
import { requireUserId } from '@/lib/auth/session'
import { ensureChannelAdapters, getChannelAdapter } from '@/lib/channels'
import { errorResponse, ok } from '@/lib/errors'
import { requireCurrentWorkspace } from '@/lib/workspace/current'

const channelParam = z.enum(['whatsapp', 'telegram'])

export async function GET(
  _request: Request,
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
    const groups = await getChannelAdapter(channel).listGroups(workspace.id)
    return ok(groups)
  } catch (error) {
    return errorResponse(error)
  }
}

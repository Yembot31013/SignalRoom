import { z } from 'zod'
import { requireUserId } from '@/lib/auth/session'
import { ensureChannelAdapters, getChannelAdapter } from '@/lib/channels'
import { errorResponse, ok } from '@/lib/errors'
import { requireCurrentWorkspace } from '@/lib/workspace/current'

const channelParam = z.enum(['whatsapp', 'telegram'])

export async function GET(
  _request: Request,
  context: { params: Promise<{ channel: string; groupId: string }> },
): Promise<Response> {
  try {
    const userId = await requireUserId()
    const workspace = await requireCurrentWorkspace(userId)
    const { channel: raw, groupId: encodedGroupId } = await context.params
    const parsed = channelParam.safeParse(raw)
    if (!parsed.success) {
      return Response.json(
        { success: false, data: null, error: 'Unknown channel.', code: 'validation' },
        { status: 400 },
      )
    }
    const groupId = decodeURIComponent(encodedGroupId)
    ensureChannelAdapters()
    const adapter = getChannelAdapter(parsed.data)
    const info = await adapter.getGroupInfo(workspace.id, groupId)
    const participants = await adapter.getParticipants(workspace.id, groupId)
    const memberCount =
      typeof info.memberCount === 'number' && info.memberCount > 0
        ? info.memberCount
        : participants.length
    return ok({
      groupId,
      name: info.name,
      memberCount,
      participants: participants.slice(0, 200),
    })
  } catch (error) {
    return errorResponse(error)
  }
}

import { z } from 'zod'
import { requireUserId } from '@/lib/auth/session'
import { enrichListenerMemberProfiles } from '@/lib/channels/contact-profile'
import { PROFILE_PAGE_SIZE } from '@/lib/channels/profile-freshness'
import { AppError, errorResponse, ok } from '@/lib/errors'
import { listMembers, requireListener } from '@/lib/repos'
import { requireCurrentWorkspace } from '@/lib/workspace/current'

type Params = { params: Promise<{ id: string }> }

const bodySchema = z.object({
  memberIds: z.array(z.string().min(1)).min(1),
})

export async function POST(request: Request, { params }: Params): Promise<Response> {
  try {
    const userId = await requireUserId()
    const { id } = await params
    const workspace = await requireCurrentWorkspace(userId)
    const listener = await requireListener(id)
    if (listener.workspaceId !== workspace.id) {
      throw new AppError('forbidden', 'Listener is not in this workspace.')
    }
    const parsed = bodySchema.safeParse(await request.json())
    if (!parsed.success) {
      throw new AppError('validation', 'Pass memberIds to enrich.')
    }
    const memberIds = parsed.data.memberIds.slice(0, PROFILE_PAGE_SIZE)
    const members = await listMembers(listener.id)
    const result = await enrichListenerMemberProfiles(listener.id, members, {
      memberIds,
      limit: PROFILE_PAGE_SIZE,
    })
    return ok({
      queued: result.queued,
      members: result.members.map((member) => ({
        id: member.id,
        name: member.name,
        avatarUrl: member.avatarUrl,
        profileAbout: member.profileAbout,
        profileSyncedAt: member.profileSyncedAt,
      })),
    })
  } catch (error) {
    return errorResponse(error)
  }
}

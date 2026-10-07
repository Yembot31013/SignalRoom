import { requireUserId } from '@/lib/auth/session'
import { AppError, errorResponse, ok } from '@/lib/errors'
import { listMembers, requireListener } from '@/lib/repos'
import { requireCurrentWorkspace } from '@/lib/workspace/current'

type Params = { params: Promise<{ id: string }> }

/** Roster + mind feed — fetched separately from the listener shell. */
export async function GET(_request: Request, { params }: Params): Promise<Response> {
  try {
    const userId = await requireUserId()
    const { id } = await params
    const workspace = await requireCurrentWorkspace(userId)
    const listener = await requireListener(id)
    if (listener.workspaceId !== workspace.id) {
      throw new AppError('forbidden', 'Listener is not in this workspace.')
    }
    const members = await listMembers(listener.id)
    members.sort((a, b) => (b.messagesCount ?? 0) - (a.messagesCount ?? 0))
    return ok({ members, total: members.length })
  } catch (error) {
    return errorResponse(error)
  }
}

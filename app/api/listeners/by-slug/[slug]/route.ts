import { requireUserId } from '@/lib/auth/session'
import { AppError, errorResponse, ok } from '@/lib/errors'
import { getListenerBySlug, listMembers, listTargetingScopes } from '@/lib/repos'
import { requireCurrentWorkspace } from '@/lib/workspace/current'

type Params = { params: Promise<{ slug: string }> }

export async function GET(_request: Request, { params }: Params): Promise<Response> {
  try {
    const userId = await requireUserId()
    const { slug } = await params
    const workspace = await requireCurrentWorkspace(userId)
    const listener = await getListenerBySlug(workspace.id, slug)
    if (!listener) {
      throw new AppError('not_found', 'Listener not found')
    }
    const [members, targeting] = await Promise.all([
      listMembers(listener.id),
      listTargetingScopes(workspace.id),
    ])
    const scope =
      targeting.find((item) => item.listenerId === listener.id) ??
      targeting.find((item) => item.isDefault) ??
      null
    return ok({ workspace, listener, members, targeting: scope })
  } catch (error) {
    return errorResponse(error)
  }
}

import { requireUserId } from '@/lib/auth/session'
import { AppError, errorResponse, ok } from '@/lib/errors'
import { hydrateTargetingScopes } from '@/lib/listeners/hydrate-targeting'
import { mergeTargetingWithProject } from '@/lib/listeners/merge-targeting'
import { getListenerBySlug, listTargetingScopes } from '@/lib/repos'
import { requireCurrentWorkspace } from '@/lib/workspace/current'

type Params = { params: Promise<{ slug: string }> }

/**
 * Light listener shell — no member roster.
 * Members load via GET /api/listeners/[id]/members so chat can mount independently.
 */
export async function GET(_request: Request, { params }: Params): Promise<Response> {
  try {
    const userId = await requireUserId()
    const { slug } = await params
    const workspace = await requireCurrentWorkspace(userId)
    const listener = await getListenerBySlug(workspace.id, slug)
    if (!listener) {
      throw new AppError('not_found', 'Listener not found')
    }
    const stored = await listTargetingScopes(workspace.id)
    const targeting = hydrateTargetingScopes(workspace.id, workspace.docs, stored)
    const project = targeting.find((item) => item.isDefault) ?? null
    const listenerScope =
      (listener.targetingScopeId
        ? targeting.find((item) => item.id === listener.targetingScopeId)
        : null) ??
      targeting.find((item) => item.listenerId === listener.id) ??
      null
    const scope = mergeTargetingWithProject(listenerScope, project)

    return ok({
      workspace: { id: workspace.id, name: workspace.name },
      listener,
      targeting: scope,
      projectTargeting: project,
    })
  } catch (error) {
    return errorResponse(error)
  }
}

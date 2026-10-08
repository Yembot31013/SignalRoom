import { requireUserId } from '@/lib/auth/session'
import { AppError, errorResponse, ok } from '@/lib/errors'
import {
  hydrateTargetingScopes,
  targetingNeedsPersist,
} from '@/lib/listeners/hydrate-targeting'
import {
  getListener,
  listTargetingScopes,
  saveListener,
  saveTargetingScope,
} from '@/lib/repos'
import { targetingScopeSchema } from '@/lib/schemas'
import { requireCurrentWorkspace } from '@/lib/workspace/current'

export async function GET(): Promise<Response> {
  try {
    const userId = await requireUserId()
    const workspace = await requireCurrentWorkspace(userId)
    const stored = await listTargetingScopes(workspace.id)
    const scopes = hydrateTargetingScopes(workspace.id, workspace.docs, stored)

    // Persist fills from docs so Hub + listeners stay in sync without a manual Save.
    await Promise.all(
      scopes.map(async (scope) => {
        const previous = stored.find((item) => item.id === scope.id) ?? null
        if (targetingNeedsPersist(previous, scope)) {
          await saveTargetingScope(scope)
        }
      }),
    )

    return ok({ workspace: { id: workspace.id, name: workspace.name }, scopes })
  } catch (error) {
    return errorResponse(error)
  }
}

export async function PUT(request: Request): Promise<Response> {
  try {
    const userId = await requireUserId()
    const workspace = await requireCurrentWorkspace(userId)
    const body: unknown = await request.json()
    const parsed = targetingScopeSchema.safeParse(body)
    if (!parsed.success) {
      throw new AppError('validation', 'Invalid targeting scope')
    }
    if (parsed.data.workspaceId !== workspace.id) {
      throw new AppError('forbidden', 'Scope does not belong to the current workspace')
    }
    const scope = await saveTargetingScope(parsed.data)
    // Keep listener.purposePrompt in sync — agent instructions read that field.
    if (scope.listenerId && scope.purpose?.trim()) {
      const listener = await getListener(scope.listenerId)
      if (listener && listener.workspaceId === workspace.id) {
        await saveListener({
          ...listener,
          purposePrompt: scope.purpose.trim(),
          targetingScopeId: scope.id,
        })
      }
    }
    return ok({ scope })
  } catch (error) {
    return errorResponse(error)
  }
}

import { projectDocsSchema } from '@/lib/schemas'
import { requireUserId } from '@/lib/auth/session'
import { errorResponse, ok } from '@/lib/errors'
import {
  hydrateTargetingScopes,
  targetingNeedsPersist,
} from '@/lib/listeners/hydrate-targeting'
import {
  getDefaultTargetingScope,
  listTargetingScopes,
  saveTargetingScope,
  saveWorkspace,
} from '@/lib/repos'
import { requireCurrentWorkspace } from '@/lib/workspace/current'

export async function PATCH(request: Request): Promise<Response> {
  try {
    const userId = await requireUserId()
    const workspace = await requireCurrentWorkspace(userId)
    const body: unknown = await request.json()
    const parsed = projectDocsSchema.safeParse(body)
    if (!parsed.success) {
      return Response.json(
        { success: false, data: null, error: 'Docs payload is invalid.', code: 'validation' },
        { status: 400 },
      )
    }
    const saved = await saveWorkspace({
      ...workspace,
      docs: parsed.data,
      status: 'ready',
    })

    const stored = await listTargetingScopes(saved.id)
    const hydrated = hydrateTargetingScopes(saved.id, saved.docs, stored)
    const project = hydrated.find((scope) => scope.isDefault) ?? hydrated[0]
    if (project) {
      const previous = (await getDefaultTargetingScope(saved.id)) ?? null
      if (targetingNeedsPersist(previous, project)) {
        await saveTargetingScope(project)
      }
    }

    return ok(saved)
  } catch (error) {
    return errorResponse(error)
  }
}

import { requireUserId } from '@/lib/auth/session'
import { AppError, errorResponse, ok } from '@/lib/errors'
import { listTargetingScopes, saveTargetingScope } from '@/lib/repos'
import { targetingScopeSchema } from '@/lib/schemas'
import { requireCurrentWorkspace } from '@/lib/workspace/current'

export async function GET(): Promise<Response> {
  try {
    const userId = await requireUserId()
    const workspace = await requireCurrentWorkspace(userId)
    const scopes = await listTargetingScopes(workspace.id)
    return ok({ workspace, scopes })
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
    return ok({ scope })
  } catch (error) {
    return errorResponse(error)
  }
}

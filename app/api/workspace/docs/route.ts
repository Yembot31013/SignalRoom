import { projectDocsSchema } from '@/lib/schemas'
import { requireUserId } from '@/lib/auth/session'
import { errorResponse, ok } from '@/lib/errors'
import { saveWorkspace } from '@/lib/repos'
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
    return ok(saved)
  } catch (error) {
    return errorResponse(error)
  }
}

import { z } from 'zod'
import { requireUserId } from '@/lib/auth/session'
import { AppError, errorResponse, ok } from '@/lib/errors'
import {
  deleteListener,
  renameListener,
  requireListener,
  setListenerStatus,
} from '@/lib/repos'
import { requireCurrentWorkspace } from '@/lib/workspace/current'

export const maxDuration = 60

type Params = { params: Promise<{ id: string }> }

const patchSchema = z
  .object({
    status: z.enum(['active', 'paused']).optional(),
    name: z.string().min(1).max(120).optional(),
  })
  .refine((value) => value.status !== undefined || value.name !== undefined, {
    message: 'Provide status and/or name.',
  })

async function requireOwnedListener(userId: string, listenerId: string) {
  const workspace = await requireCurrentWorkspace(userId)
  const listener = await requireListener(listenerId)
  if (listener.workspaceId !== workspace.id) {
    throw new AppError('forbidden', 'Listener is not in this workspace.')
  }
  return { workspace, listener }
}

export async function PATCH(request: Request, { params }: Params): Promise<Response> {
  try {
    const userId = await requireUserId()
    const { id } = await params
    await requireOwnedListener(userId, id)
    const parsed = patchSchema.safeParse(await request.json())
    if (!parsed.success) {
      throw new AppError('validation', 'Provide a valid status and/or name.')
    }

    let listener = await requireListener(id)
    if (parsed.data.name !== undefined) {
      listener = await renameListener(id, parsed.data.name)
    }
    if (parsed.data.status !== undefined) {
      listener = await setListenerStatus(id, parsed.data.status)
    }
    return ok({ listener })
  } catch (error) {
    return errorResponse(error)
  }
}

export async function DELETE(_request: Request, { params }: Params): Promise<Response> {
  try {
    const userId = await requireUserId()
    const { id } = await params
    await requireOwnedListener(userId, id)
    await deleteListener(id)
    return ok({ deleted: true })
  } catch (error) {
    return errorResponse(error)
  }
}

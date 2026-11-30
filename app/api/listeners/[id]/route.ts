import { z } from 'zod'
import { requireUserId } from '@/lib/auth/session'
import { getAiModel } from '@/lib/ai/models'
import { isModelEnabled } from '@/lib/ai/provider'
import { AppError, errorResponse, ok } from '@/lib/errors'
import {
  deleteListener,
  renameListener,
  requireListener,
  saveListener,
  setListenerStatus,
} from '@/lib/repos'
import { requireCurrentWorkspace } from '@/lib/workspace/current'

export const maxDuration = 60

type Params = { params: Promise<{ id: string }> }

const patchSchema = z
  .object({
    status: z.enum(['active', 'paused']).optional(),
    name: z.string().min(1).max(120).optional(),
    /** Empty string clears the per-listener override (inherit workspace default). */
    modelId: z.string().max(80).nullable().optional(),
  })
  .refine(
    (value) =>
      value.status !== undefined || value.name !== undefined || value.modelId !== undefined,
    {
      message: 'Provide status, name, and/or modelId.',
    },
  )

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
      throw new AppError('validation', 'Provide a valid status, name, and/or modelId.')
    }

    let listener = await requireListener(id)
    if (parsed.data.name !== undefined) {
      listener = await renameListener(id, parsed.data.name)
    }
    if (parsed.data.status !== undefined) {
      listener = await setListenerStatus(id, parsed.data.status)
    }
    if (parsed.data.modelId !== undefined) {
      const raw = parsed.data.modelId?.trim() || ''
      if (!raw) {
        const { modelId: unusedModelId, ...rest } = listener
        void unusedModelId
        listener = await saveListener(rest)
      } else {
        const model = getAiModel(raw)
        if (!model) throw new AppError('validation', 'Unknown AI model.')
        if (!isModelEnabled(model.id)) {
          throw new AppError(
            'validation',
            model.provider === 'google'
              ? 'Add GOOGLE_GENERATIVE_AI_API_KEY or GEMINI_API_KEY first.'
              : model.provider === 'openai'
                ? 'Add OPENAI_API_KEY first.'
                : 'Add ANTHROPIC_API_KEY first.',
          )
        }
        listener = await saveListener({ ...listener, modelId: model.id })
      }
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

import { z } from 'zod'
import { requireUserId } from '@/lib/auth/session'
import { getAiModel } from '@/lib/ai/models'
import { isModelEnabled } from '@/lib/ai/provider'
import { AppError, errorResponse, ok } from '@/lib/errors'
import { saveWorkspace } from '@/lib/repos'
import { requireCurrentWorkspace } from '@/lib/workspace/current'

const patchSchema = z.object({
  defaultModelId: z.string().min(1),
})

export async function PATCH(request: Request): Promise<Response> {
  try {
    const userId = await requireUserId()
    const workspace = await requireCurrentWorkspace(userId)
    const parsed = patchSchema.safeParse(await request.json())
    if (!parsed.success) {
      throw new AppError('validation', 'defaultModelId is required.')
    }
    const model = getAiModel(parsed.data.defaultModelId)
    if (!model) {
      throw new AppError('validation', 'Unknown AI model.')
    }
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
    const saved = await saveWorkspace({
      ...workspace,
      defaultModelId: model.id,
    })
    return ok({ workspace: saved, defaultModelId: saved.defaultModelId })
  } catch (error) {
    return errorResponse(error)
  }
}

import { requireUserId } from '@/lib/auth/session'
import { listedModels } from '@/lib/ai/provider'
import { DEFAULT_MODEL_ID } from '@/lib/ai/models'
import { errorResponse, ok } from '@/lib/errors'
import { requireCurrentWorkspace } from '@/lib/workspace/current'

export async function GET(): Promise<Response> {
  try {
    const userId = await requireUserId()
    const workspace = await requireCurrentWorkspace(userId)
    const models = listedModels().map((model) => ({
      id: model.id,
      label: model.label,
      provider: model.provider,
      costTier: model.costTier,
      description: model.description,
      recommended: Boolean(model.recommended),
      enabled: model.enabled,
      disabledReason: model.disabledReason,
    }))
    return ok({
      models,
      defaultModelId: workspace.defaultModelId,
      recommendedModelId: DEFAULT_MODEL_ID,
    })
  } catch (error) {
    return errorResponse(error)
  }
}

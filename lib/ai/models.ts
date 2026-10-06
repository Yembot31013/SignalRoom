export type ModelCapability = 'chat' | 'tools' | 'vision'
export type AiProviderId = 'google' | 'openai'

export type AiModel = {
  id: string
  apiModelId: string
  label: string
  provider: AiProviderId
  capabilities: readonly ModelCapability[]
  costTier: 'economy' | 'standard' | 'premium'
  description: string
}

export const AI_MODELS = [
  {
    id: 'gemini-2.5-flash',
    apiModelId: 'gemini-2.5-flash',
    label: 'Gemini 2.5 Flash',
    provider: 'google',
    capabilities: ['chat', 'tools'] as const,
    costTier: 'economy',
    description: 'Fast default for listening, scoring, and tool loops.',
  },
  {
    id: 'gemini-2.5-pro',
    apiModelId: 'gemini-2.5-pro',
    label: 'Gemini 2.5 Pro',
    provider: 'google',
    capabilities: ['chat', 'tools'] as const,
    costTier: 'premium',
    description: 'Deeper reasoning for workspace extraction and hard targeting.',
  },
  {
    id: 'gpt-4.1-mini',
    apiModelId: 'gpt-4.1-mini',
    label: 'GPT-4.1 Mini',
    provider: 'openai',
    capabilities: ['chat', 'tools'] as const,
    costTier: 'economy',
    description: 'Cheap alternate for drafts and classification.',
  },
] as const satisfies readonly AiModel[]

export type AiModelId = (typeof AI_MODELS)[number]['id']

export const DEFAULT_MODEL_ID: AiModelId = 'gemini-2.5-flash'

export function listAiModels(): readonly AiModel[] {
  return AI_MODELS
}

export function getAiModel(id: string): AiModel | null {
  return AI_MODELS.find((model) => model.id === id) ?? null
}

export function requireAiModel(id: string): AiModel {
  const model = getAiModel(id)
  if (!model) {
    throw new Error(`Unknown AI model: ${id}`)
  }
  return model
}

export function modelsAvailable(
  keys: { google: boolean; openai: boolean },
): Array<AiModel & { enabled: boolean; disabledReason: string | null }> {
  return AI_MODELS.map((model) => {
    const enabled = model.provider === 'google' ? keys.google : keys.openai
    return {
      ...model,
      enabled,
      disabledReason: enabled
        ? null
        : model.provider === 'google'
          ? 'Add GOOGLE_GENERATIVE_AI_API_KEY or GEMINI_API_KEY.'
          : 'Add OPENAI_API_KEY.',
    }
  })
}

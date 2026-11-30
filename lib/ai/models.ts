export type ModelCapability = 'chat' | 'tools' | 'vision'
export type AiProviderId = 'google' | 'openai' | 'anthropic'

export type AiModel = {
  id: string
  apiModelId: string
  label: string
  provider: AiProviderId
  capabilities: readonly ModelCapability[]
  costTier: 'economy' | 'standard' | 'premium'
  description: string
  /** Shown in UI as the cheap recommended default when enabled. */
  recommended?: boolean
}

export const AI_MODELS = [
  {
    id: 'gemini-2.5-flash',
    apiModelId: 'gemini-2.5-flash',
    label: 'Gemini 2.5 Flash',
    provider: 'google',
    capabilities: ['chat', 'tools'] as const,
    costTier: 'economy',
    recommended: true,
    description: 'Cheapest recommended default — fast for listening, scoring, and tool loops.',
  },
  {
    id: 'gemini-2.5-pro',
    apiModelId: 'gemini-2.5-pro',
    label: 'Gemini 2.5 Pro',
    provider: 'google',
    capabilities: ['chat', 'tools'] as const,
    costTier: 'premium',
    description: 'Deeper Gemini reasoning for hard extraction and targeting.',
  },
  {
    id: 'gpt-4.1-mini',
    apiModelId: 'gpt-4.1-mini',
    label: 'GPT-4.1 Mini',
    provider: 'openai',
    capabilities: ['chat', 'tools'] as const,
    costTier: 'economy',
    description: 'OpenAI economy alternate for drafts and classification.',
  },
  {
    id: 'claude-haiku-4-5',
    apiModelId: 'claude-haiku-4-5',
    label: 'Claude Haiku 4.5',
    provider: 'anthropic',
    capabilities: ['chat', 'tools'] as const,
    costTier: 'economy',
    description: 'Anthropic economy model for fast agent turns.',
  },
  {
    id: 'claude-sonnet-4-5',
    apiModelId: 'claude-sonnet-4-5',
    label: 'Claude Sonnet 4.5',
    provider: 'anthropic',
    capabilities: ['chat', 'tools'] as const,
    costTier: 'standard',
    description: 'Strong Anthropic default for tool-using agent chat.',
  },
] as const satisfies readonly AiModel[]

export type AiModelId = (typeof AI_MODELS)[number]['id']

export const DEFAULT_MODEL_ID: AiModelId = 'gemini-2.5-flash'

export type ProviderKeyFlags = {
  google: boolean
  openai: boolean
  anthropic: boolean
}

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

export function providerDisabledReason(provider: AiProviderId): string {
  if (provider === 'google') return 'Add GOOGLE_GENERATIVE_AI_API_KEY or GEMINI_API_KEY.'
  if (provider === 'openai') return 'Add OPENAI_API_KEY.'
  return 'Add ANTHROPIC_API_KEY.'
}

export function modelsAvailable(
  keys: ProviderKeyFlags,
): Array<AiModel & { enabled: boolean; disabledReason: string | null }> {
  return AI_MODELS.map((model) => {
    const enabled = keys[model.provider]
    return {
      ...model,
      enabled,
      disabledReason: enabled ? null : providerDisabledReason(model.provider),
    }
  })
}

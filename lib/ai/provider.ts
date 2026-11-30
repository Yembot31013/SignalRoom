import { createAnthropic } from '@ai-sdk/anthropic'
import { createGoogleGenerativeAI } from '@ai-sdk/google'
import { createOpenAI } from '@ai-sdk/openai'
import type { LanguageModel } from 'ai'
import { getEnv } from '@/lib/env'
import {
  getAiModel,
  modelsAvailable,
  requireAiModel,
  DEFAULT_MODEL_ID,
  type AiModelId,
  type ProviderKeyFlags,
} from '@/lib/ai/models'
import type { Listener, Workspace } from '@/lib/schemas'

export function googleApiKey(): string | undefined {
  const env = getEnv()
  return env.GOOGLE_GENERATIVE_AI_API_KEY ?? env.GEMINI_API_KEY
}

export function openaiApiKey(): string | undefined {
  return getEnv().OPENAI_API_KEY
}

export function anthropicApiKey(): string | undefined {
  return getEnv().ANTHROPIC_API_KEY
}

export function hasAnyAiKey(): boolean {
  return Boolean(googleApiKey() || openaiApiKey() || anthropicApiKey())
}

export function providerKeys(): ProviderKeyFlags {
  return {
    google: Boolean(googleApiKey()),
    openai: Boolean(openaiApiKey()),
    anthropic: Boolean(anthropicApiKey()),
  }
}

export function listedModels() {
  return modelsAvailable(providerKeys())
}

export function isModelEnabled(modelId: string): boolean {
  const model = getAiModel(modelId)
  if (!model) return false
  return providerKeys()[model.provider]
}

/** First enabled catalog model, preferring the cheap Gemini default. */
export function pickConfiguredModelId(): AiModelId | null {
  const listed = listedModels()
  if (listed.some((model) => model.id === DEFAULT_MODEL_ID && model.enabled)) {
    return DEFAULT_MODEL_ID
  }
  const fallback = listed.find((model) => model.enabled)
  return fallback ? (fallback.id as AiModelId) : null
}

/**
 * Prefer listener override → workspace default → first enabled catalog model.
 * Throws if the chosen id is unknown or its provider key is missing.
 */
export function resolveWorkspaceModelId(input: {
  workspace?: Pick<Workspace, 'defaultModelId'> | null
  listener?: Pick<Listener, 'modelId'> | null
}): AiModelId {
  const candidates = [
    input.listener?.modelId?.trim(),
    input.workspace?.defaultModelId?.trim(),
    pickConfiguredModelId() ?? undefined,
  ].filter((value): value is string => Boolean(value))

  for (const candidate of candidates) {
    const model = getAiModel(candidate)
    if (!model) continue
    if (!providerKeys()[model.provider]) {
      if (candidate === input.listener?.modelId || candidate === input.workspace?.defaultModelId) {
        throw new Error(
          `Model "${model.label}" needs a ${model.provider} API key. ${
            model.provider === 'google'
              ? 'Add GOOGLE_GENERATIVE_AI_API_KEY or GEMINI_API_KEY.'
              : model.provider === 'openai'
                ? 'Add OPENAI_API_KEY.'
                : 'Add ANTHROPIC_API_KEY.'
          }`,
        )
      }
      continue
    }
    return model.id as AiModelId
  }

  throw new Error(
    'No AI provider key configured. Add GOOGLE_GENERATIVE_AI_API_KEY (recommended), OPENAI_API_KEY, and/or ANTHROPIC_API_KEY.',
  )
}

export function resolveLanguageModel(modelId: string): LanguageModel {
  const model = requireAiModel(modelId)
  if (model.provider === 'google') {
    const apiKey = googleApiKey()
    if (!apiKey) {
      throw new Error('Add GOOGLE_GENERATIVE_AI_API_KEY or GEMINI_API_KEY to call Gemini.')
    }
    return createGoogleGenerativeAI({ apiKey })(model.apiModelId)
  }
  if (model.provider === 'anthropic') {
    const apiKey = anthropicApiKey()
    if (!apiKey) {
      throw new Error('Add ANTHROPIC_API_KEY to call Claude.')
    }
    // Cast: @ai-sdk/anthropic may resolve a newer @ai-sdk/provider than google/openai.
    return createAnthropic({ apiKey })(model.apiModelId) as LanguageModel
  }
  const apiKey = openaiApiKey()
  if (!apiKey) {
    throw new Error('Add OPENAI_API_KEY to call OpenAI.')
  }
  return createOpenAI({ apiKey })(model.apiModelId)
}

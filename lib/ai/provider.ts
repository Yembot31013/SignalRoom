import { createGoogleGenerativeAI } from '@ai-sdk/google'
import { createOpenAI } from '@ai-sdk/openai'
import type { LanguageModel } from 'ai'
import { getEnv } from '@/lib/env'
import { modelsAvailable, requireAiModel, DEFAULT_MODEL_ID, type AiModelId } from '@/lib/ai/models'

export function googleApiKey(): string | undefined {
  const env = getEnv()
  return env.GOOGLE_GENERATIVE_AI_API_KEY ?? env.GEMINI_API_KEY
}

export function openaiApiKey(): string | undefined {
  return getEnv().OPENAI_API_KEY
}

export function hasAnyAiKey(): boolean {
  return Boolean(googleApiKey() || openaiApiKey())
}

export function providerKeys(): { google: boolean; openai: boolean } {
  return {
    google: Boolean(googleApiKey()),
    openai: Boolean(openaiApiKey()),
  }
}

export function listedModels() {
  return modelsAvailable(providerKeys())
}

export function pickConfiguredModelId(): AiModelId | null {
  const listed = listedModels()
  if (listed.some((model) => model.id === DEFAULT_MODEL_ID && model.enabled)) {
    return DEFAULT_MODEL_ID
  }
  const fallback = listed.find((model) => model.enabled)
  if (!fallback) return null
  if (
    fallback.id === 'gemini-2.5-flash' ||
    fallback.id === 'gemini-2.5-pro' ||
    fallback.id === 'gpt-4.1-mini'
  ) {
    return fallback.id
  }
  return null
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
  const apiKey = openaiApiKey()
  if (!apiKey) {
    throw new Error('Add OPENAI_API_KEY to call OpenAI.')
  }
  return createOpenAI({ apiKey })(model.apiModelId)
}

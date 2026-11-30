import { createGoogleGenerativeAI } from '@ai-sdk/google'
import { createOpenAI } from '@ai-sdk/openai'
import { embed, embedMany } from 'ai'
import { googleApiKey, openaiApiKey } from '@/lib/ai/provider'

const OPENAI_EMBED_MODEL = 'text-embedding-3-small'
const GOOGLE_EMBED_MODEL = 'text-embedding-004'

type EmbeddingModel = Parameters<typeof embed>[0]['model']

export type EmbeddingConfig = {
  modelId: string
  model: EmbeddingModel
}

export function resolveEmbeddingConfig(): EmbeddingConfig | null {
  const openaiKey = openaiApiKey()
  if (openaiKey) {
    return {
      modelId: `openai/${OPENAI_EMBED_MODEL}`,
      model: createOpenAI({ apiKey: openaiKey }).embedding(OPENAI_EMBED_MODEL),
    }
  }
  const googleKey = googleApiKey()
  if (googleKey) {
    return {
      modelId: `google/${GOOGLE_EMBED_MODEL}`,
      model: createGoogleGenerativeAI({ apiKey: googleKey }).textEmbeddingModel(
        GOOGLE_EMBED_MODEL,
      ),
    }
  }
  return null
}

export function embeddingsAvailable(): boolean {
  return resolveEmbeddingConfig() !== null
}

export function activeEmbeddingModelId(): string | null {
  return resolveEmbeddingConfig()?.modelId ?? null
}

/** Embed one string. Returns null when no embedding provider is configured. */
export async function embedText(value: string): Promise<number[] | null> {
  const config = resolveEmbeddingConfig()
  if (!config) return null
  const trimmed = value.trim()
  if (!trimmed) return null
  const { embedding } = await embed({ model: config.model, value: trimmed })
  return embedding
}

/** Batch embed. Returns null when no embedding provider is configured. */
export async function embedTexts(values: string[]): Promise<number[][] | null> {
  const config = resolveEmbeddingConfig()
  if (!config) return null
  const cleaned = values.map((value) => value.trim()).filter(Boolean)
  if (cleaned.length === 0) return []
  const { embeddings } = await embedMany({ model: config.model, values: cleaned })
  return embeddings
}

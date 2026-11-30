import { cosineSimilarity } from 'ai'
import { activeEmbeddingModelId, embedText } from '@/lib/ai/embed'
import { getKv } from '@/lib/kv'
import { nowIso, type Learning } from '@/lib/schemas'
import { keys } from './keys'
import {
  listActiveLearningsForPrompt,
  listListenerLearnings,
  listWorkspaceLearnings,
} from './learnings-repo'

export type LearningVectorRecord = {
  learningId: string
  workspaceId: string
  scope: Learning['scope']
  listenerId?: string
  status: Learning['status']
  kind: Learning['kind']
  text: string
  embedding: number[]
  /** Provider/model id used to produce embedding — skip on mismatch. */
  embedModel?: string
  updatedAt: string
}

export type RecalledLearning = {
  learning: Learning
  score: number
}

const DEFAULT_TOP_K = 6
const MIN_SCORE = 0.35

/** Flatten a learning into the text we embed (cerebrum cell). */
export function learningToEmbedText(learning: Learning): string {
  return [
    `kind: ${learning.kind}`,
    `title: ${learning.title}`,
    `rule: ${learning.rule}`,
    learning.when ? `when: ${learning.when}` : '',
    learning.doInstead ? `instead: ${learning.doInstead}` : '',
    learning.evidence ? `evidence: ${learning.evidence}` : '',
  ]
    .filter(Boolean)
    .join('\n')
}

export async function listLearningVectors(
  workspaceId: string,
): Promise<LearningVectorRecord[]> {
  const raw = await getKv().get(keys.workspaceLearningVectors(workspaceId))
  if (!Array.isArray(raw)) return []
  return raw.filter(isLearningVectorRecord)
}

async function writeLearningVectors(
  workspaceId: string,
  rows: LearningVectorRecord[],
): Promise<void> {
  await getKv().set(keys.workspaceLearningVectors(workspaceId), rows)
}

/**
 * Upsert or drop the vector for one learning.
 * Soft-fails (no throw) when embeddings are unavailable.
 * On embed failure for an existing id, drops the stale vector so keyword fallback wins.
 */
export async function syncLearningMemory(learning: Learning): Promise<boolean> {
  if (learning.status !== 'active') {
    await removeLearningVector(learning.workspaceId, learning.id)
    return false
  }
  const text = learningToEmbedText(learning)
  const embedModel = activeEmbeddingModelId()
  let embedding: number[] | null = null
  try {
    embedding = await embedText(text)
  } catch (error) {
    console.error('[learnings-memory] embed failed', {
      learningId: learning.id,
      error: error instanceof Error ? error.message : String(error),
    })
    await removeLearningVector(learning.workspaceId, learning.id)
    return false
  }
  if (!embedding || !embedModel) {
    await removeLearningVector(learning.workspaceId, learning.id)
    return false
  }

  const rows = await listLearningVectors(learning.workspaceId)
  const next: LearningVectorRecord = {
    learningId: learning.id,
    workspaceId: learning.workspaceId,
    scope: learning.scope,
    ...(learning.listenerId ? { listenerId: learning.listenerId } : {}),
    status: learning.status,
    kind: learning.kind,
    text,
    embedding,
    embedModel,
    updatedAt: nowIso(),
  }
  const without = rows.filter((row) => row.learningId !== learning.id)
  await writeLearningVectors(learning.workspaceId, [next, ...without])
  return true
}

export async function removeLearningVector(
  workspaceId: string,
  learningId: string,
): Promise<void> {
  const rows = await listLearningVectors(workspaceId)
  const next = rows.filter((row) => row.learningId !== learningId)
  if (next.length === rows.length) return
  await writeLearningVectors(workspaceId, next)
}

/** Drop vectors that no longer match an active learning in this workspace brain. */
export async function pruneLearningVectors(workspaceId: string): Promise<number> {
  const [workspace, vectors] = await Promise.all([
    listWorkspaceLearnings(workspaceId),
    listLearningVectors(workspaceId),
  ])
  const listenerIds = [
    ...new Set(
      vectors
        .filter((row) => row.scope === 'listener' && row.listenerId)
        .map((row) => row.listenerId as string),
    ),
  ]
  const listenerRows = (
    await Promise.all(listenerIds.map((id) => listListenerLearnings(id)))
  ).flat()
  const activeIds = new Set(
    [...workspace, ...listenerRows]
      .filter((row) => row.status === 'active' && row.workspaceId === workspaceId)
      .map((row) => row.id),
  )
  const kept = vectors.filter((row) => activeIds.has(row.learningId))
  const removed = vectors.length - kept.length
  if (removed > 0) await writeLearningVectors(workspaceId, kept)
  return removed
}

/**
 * Semantic recall over the workspace cerebrum.
 * Falls back to keyword overlap when embeddings are unavailable,
 * dimensions mismatch, or cosine scores are all below threshold.
 */
export async function recallLearnings(input: {
  workspaceId: string
  listenerId?: string
  query: string
  topK?: number
  minScore?: number
}): Promise<RecalledLearning[]> {
  const query = input.query.trim()
  if (!query) return []
  const topK = input.topK ?? DEFAULT_TOP_K
  const minScore = input.minScore ?? MIN_SCORE

  const active = await listActiveLearningsForPrompt({
    workspaceId: input.workspaceId,
    listenerId: input.listenerId,
  })
  if (active.length === 0) return []

  const vectors = await listLearningVectors(input.workspaceId)
  const allowedIds = new Set(active.map((row) => row.id))
  const candidateVectors = vectors.filter((row) => {
    if (!allowedIds.has(row.learningId)) return false
    if (row.scope === 'listener' && input.listenerId && row.listenerId !== input.listenerId) {
      return false
    }
    return true
  })

  let queryEmbedding: number[] | null = null
  try {
    queryEmbedding = await embedText(query)
  } catch (error) {
    console.error('[learnings-memory] query embed failed', {
      error: error instanceof Error ? error.message : String(error),
    })
  }

  if (queryEmbedding && candidateVectors.length > 0) {
    const embedModel = activeEmbeddingModelId()
    const ranked = rankVectorsByCosine(
      queryEmbedding,
      candidateVectors,
      topK,
      minScore,
      embedModel,
    )
    if (ranked.length > 0) {
      const byId = new Map(active.map((row) => [row.id, row]))
      return ranked
        .map((hit) => {
          const learning = byId.get(hit.learningId)
          if (!learning) return null
          return { learning, score: hit.score }
        })
        .filter((row): row is RecalledLearning => row !== null)
    }
  }

  return rankLearningsByKeyword(query, active, topK)
}

export function rankVectorsByCosine(
  queryEmbedding: number[],
  rows: LearningVectorRecord[],
  topK: number,
  minScore: number,
  embedModel?: string | null,
): Array<{ learningId: string; score: number }> {
  const dims = queryEmbedding.length
  return rows
    .filter((row) => {
      if (row.embedding.length !== dims) return false
      if (embedModel && row.embedModel && row.embedModel !== embedModel) return false
      return true
    })
    .map((row) => {
      try {
        return {
          learningId: row.learningId,
          score: cosineSimilarity(queryEmbedding, row.embedding),
        }
      } catch {
        return { learningId: row.learningId, score: Number.NaN }
      }
    })
    .filter((row) => Number.isFinite(row.score) && row.score >= minScore)
    .sort((a, b) => b.score - a.score)
    .slice(0, topK)
}

export function rankLearningsByKeyword(
  query: string,
  learnings: Learning[],
  topK: number,
): RecalledLearning[] {
  const tokens = tokenize(query)
  if (tokens.length === 0) return learnings.slice(0, topK).map((learning) => ({ learning, score: 0 }))
  return learnings
    .map((learning) => {
      const hay = tokenize(learningToEmbedText(learning))
      const hits = tokens.filter((token) => hay.includes(token)).length
      const score = hits / tokens.length
      return { learning, score }
    })
    .filter((row) => row.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, topK)
}

/** Re-index every active learning (operator/API repair path). */
export async function reindexWorkspaceMemory(input: {
  workspaceId: string
  listenerId?: string
}): Promise<{ indexed: number; skipped: number }> {
  const rows = await listActiveLearningsForPrompt(input)
  let indexed = 0
  let skipped = 0
  for (const row of rows) {
    const ok = await syncLearningMemory(row)
    if (ok) indexed += 1
    else skipped += 1
  }
  await pruneLearningVectors(input.workspaceId)
  return { indexed, skipped }
}

function tokenize(value: string): string[] {
  return value
    .toLowerCase()
    .split(/[^a-z0-9]+/i)
    .map((part) => part.trim())
    .filter((part) => part.length >= 3)
}

function isLearningVectorRecord(value: unknown): value is LearningVectorRecord {
  if (!value || typeof value !== 'object') return false
  const row = value as LearningVectorRecord
  return (
    typeof row.learningId === 'string' &&
    typeof row.workspaceId === 'string' &&
    Array.isArray(row.embedding) &&
    row.embedding.every((n) => typeof n === 'number') &&
    typeof row.text === 'string'
  )
}

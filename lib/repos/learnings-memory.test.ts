import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { resetEnvCache } from '@/lib/env'
import { getKv, resetKvForTests } from '@/lib/kv'
import {
  createLearningInput,
  saveLearning,
} from '@/lib/repos/learnings-repo'
import {
  learningToEmbedText,
  listLearningVectors,
  rankLearningsByKeyword,
  rankVectorsByCosine,
  recallLearnings,
  type LearningVectorRecord,
} from '@/lib/repos/learnings-memory'
import { keys } from '@/lib/repos/keys'

const embedTextMock = vi.fn(async (value: string) => {
  if (value.includes('freelancer')) return [1, 0, 0]
  if (value.includes('mid-market') || value.includes('team size')) return [0.9, 0.1, 0]
  if (value.includes('follow-up') || value.includes('quiet')) return [0, 1, 0]
  if (value.includes('booking') || value.includes('calendar')) return [0, 0, 1]
  return [0.2, 0.2, 0.2]
})

vi.mock('@/lib/ai/embed', () => ({
  embedText: (value: string) => embedTextMock(value),
  embedTexts: vi.fn(async () => null),
  embeddingsAvailable: vi.fn(() => true),
  activeEmbeddingModelId: vi.fn(() => 'openai/text-embedding-3-small'),
}))

describe('learnings-memory', () => {
  beforeEach(() => {
    process.env.APP_MODE = 'demo'
    resetEnvCache()
    resetKvForTests()
    embedTextMock.mockImplementation(async (value: string) => {
      if (value.includes('freelancer')) return [1, 0, 0]
      if (value.includes('mid-market') || value.includes('team size')) return [0.9, 0.1, 0]
      if (value.includes('follow-up') || value.includes('quiet')) return [0, 1, 0]
      if (value.includes('booking') || value.includes('calendar')) return [0, 0, 1]
      return [0.2, 0.2, 0.2]
    })
  })

  afterEach(() => {
    resetKvForTests()
    resetEnvCache()
    vi.clearAllMocks()
  })

  it('builds embed text from distilled fields', () => {
    const learning = createLearningInput({
      workspaceId: 'ws_1',
      scope: 'workspace',
      kind: 'qualification',
      title: 'Skip freelancers',
      rule: 'Do not add freelancers when ICP is mid-market teams.',
      when: 'Mind card looks solo',
      doInstead: 'Ask about team size first',
      source: 'agent',
    })
    const text = learningToEmbedText(learning)
    expect(text).toMatch(/kind: qualification/)
    expect(text).toMatch(/Skip freelancers/)
    expect(text).toMatch(/Ask about team size/)
  })

  it('indexes on save and recalls by cosine similarity', async () => {
    await saveLearning(
      createLearningInput({
        workspaceId: 'ws_1',
        scope: 'workspace',
        kind: 'qualification',
        title: 'Skip freelancers',
        rule: 'Do not add freelancers when ICP is mid-market teams.',
        doInstead: 'Ask about team size first',
        source: 'operator',
      }),
    )
    await saveLearning(
      createLearningInput({
        workspaceId: 'ws_1',
        scope: 'workspace',
        kind: 'followup',
        title: 'Quiet follow-up',
        rule: 'Keep quiet follow-ups soft and short.',
        source: 'operator',
      }),
    )

    const vectors = await listLearningVectors('ws_1')
    expect(vectors.length).toBe(2)
    expect(vectors[0]?.embedModel).toBe('openai/text-embedding-3-small')

    const hits = await recallLearnings({
      workspaceId: 'ws_1',
      query: 'Should we Mind this freelancer for mid-market ICP?',
      topK: 3,
      minScore: 0.2,
    })
    expect(hits.length).toBeGreaterThan(0)
    expect(hits[0]?.learning.title).toMatch(/freelancer/i)
  })

  it('removes vectors when a learning is archived', async () => {
    const learning = await saveLearning(
      createLearningInput({
        workspaceId: 'ws_1',
        scope: 'workspace',
        kind: 'outreach',
        title: 'Soft open',
        rule: 'Stay soft on cold opens in every room.',
        source: 'operator',
      }),
    )
    expect(await listLearningVectors('ws_1')).toHaveLength(1)

    await saveLearning({ ...learning, status: 'archived' })
    expect(await listLearningVectors('ws_1')).toHaveLength(0)
  })

  it('drops stale vector when re-embed fails after update', async () => {
    const learning = await saveLearning(
      createLearningInput({
        workspaceId: 'ws_1',
        scope: 'workspace',
        kind: 'outreach',
        title: 'Soft open',
        rule: 'Stay soft on cold opens in every room.',
        source: 'operator',
      }),
    )
    expect(await listLearningVectors('ws_1')).toHaveLength(1)

    embedTextMock.mockResolvedValueOnce(null)
    await saveLearning({
      ...learning,
      rule: 'Updated rule about soft opens that should re-index.',
    })
    expect(await listLearningVectors('ws_1')).toHaveLength(0)
  })

  it('falls back to keyword when cosine scores are all below threshold', async () => {
    const learning = await saveLearning(
      createLearningInput({
        workspaceId: 'ws_1',
        scope: 'workspace',
        kind: 'qualification',
        title: 'Agency buyers',
        rule: 'Prefer agencies with retainer spend over freelancers.',
        source: 'operator',
      }),
    )
    // Force orthogonal query embedding so cosine stays near 0.
    embedTextMock.mockImplementation(async (value: string) => {
      if (value === 'agency retainer buyers') return [0, 0, 1]
      if (value.includes(learning.title) || value.includes('agencies')) return [1, 0, 0]
      return [1, 0, 0]
    })

    const hits = await recallLearnings({
      workspaceId: 'ws_1',
      query: 'agency retainer buyers',
      topK: 3,
      minScore: 0.9,
    })
    expect(hits.length).toBeGreaterThan(0)
    expect(hits[0]?.learning.title).toMatch(/Agency/i)
  })

  it('skips dimension-mismatched vectors instead of throwing', () => {
    const rows: LearningVectorRecord[] = [
      {
        learningId: 'ok',
        workspaceId: 'ws_1',
        scope: 'workspace',
        status: 'active',
        kind: 'outreach',
        text: 'a',
        embedding: [1, 0, 0],
        embedModel: 'openai/text-embedding-3-small',
        updatedAt: new Date().toISOString(),
      },
      {
        learningId: 'legacy',
        workspaceId: 'ws_1',
        scope: 'workspace',
        status: 'active',
        kind: 'outreach',
        text: 'b',
        embedding: [1, 0],
        embedModel: 'google/text-embedding-004',
        updatedAt: new Date().toISOString(),
      },
    ]
    const ranked = rankVectorsByCosine(
      [1, 0, 0],
      rows,
      5,
      0.5,
      'openai/text-embedding-3-small',
    )
    expect(ranked).toEqual([{ learningId: 'ok', score: 1 }])
  })

  it('ranks keyword fallback when vectors are empty', async () => {
    const a = createLearningInput({
      workspaceId: 'ws_1',
      scope: 'workspace',
      kind: 'qualification',
      title: 'Agency buyers',
      rule: 'Prefer agencies with retainer spend.',
      source: 'operator',
    })
    const b = createLearningInput({
      workspaceId: 'ws_1',
      scope: 'workspace',
      kind: 'followup',
      title: 'Quiet nudge',
      rule: 'One soft nudge after silence.',
      source: 'operator',
    })
    await getKv().set(keys.workspaceLearnings('ws_1'), [a, b])

    const hits = rankLearningsByKeyword('agency retainer buyers', [a, b], 2)
    expect(hits[0]?.learning.title).toMatch(/Agency/i)
  })

  it('filters cosine ranks by min score', () => {
    const rows: LearningVectorRecord[] = [
      {
        learningId: 'a',
        workspaceId: 'ws_1',
        scope: 'workspace',
        status: 'active',
        kind: 'outreach',
        text: 'a',
        embedding: [1, 0],
        updatedAt: new Date().toISOString(),
      },
      {
        learningId: 'b',
        workspaceId: 'ws_1',
        scope: 'workspace',
        status: 'active',
        kind: 'outreach',
        text: 'b',
        embedding: [0, 1],
        updatedAt: new Date().toISOString(),
      },
    ]
    const ranked = rankVectorsByCosine([1, 0], rows, 5, 0.5)
    expect(ranked).toEqual([{ learningId: 'a', score: 1 }])
  })

  it('prunes vectors when legacy logistics seeds auto-archive', async () => {
    await saveLearning(
      createLearningInput({
        workspaceId: 'ws_legacy',
        scope: 'workspace',
        kind: 'role',
        title: 'Shipper vs logistics brand',
        rule:
          'Shippers (need-a-rider / bare A→B): skip Mind when ICP is fleet/ops — never invent courier intros.',
        source: 'agent',
      }),
    )
    expect(await listLearningVectors('ws_legacy')).toHaveLength(1)

    const { listActiveLearningsForPrompt } = await import('@/lib/repos/learnings-repo')
    const active = await listActiveLearningsForPrompt({ workspaceId: 'ws_legacy' })
    expect(active).toEqual([])
    expect(await listLearningVectors('ws_legacy')).toHaveLength(0)
  })
})

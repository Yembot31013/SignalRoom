import { createId } from '@/lib/ids'
import { getKv } from '@/lib/kv'
import { nowIso, learningSchema, type Learning, type LearningKind } from '@/lib/schemas'
import { keys } from './keys'

const MAX_ACTIVE_WORKSPACE = 40
const MAX_ACTIVE_LISTENER = 15

export async function listWorkspaceLearnings(workspaceId: string): Promise<Learning[]> {
  const raw = await getKv().get(keys.workspaceLearnings(workspaceId))
  if (!Array.isArray(raw)) return []
  return raw
    .map((row) => learningSchema.safeParse(row))
    .filter((result) => result.success)
    .map((result) => result.data)
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
}

export async function listListenerLearnings(listenerId: string): Promise<Learning[]> {
  const raw = await getKv().get(keys.listenerLearnings(listenerId))
  if (!Array.isArray(raw)) return []
  return raw
    .map((row) => learningSchema.safeParse(row))
    .filter((result) => result.success)
    .map((result) => result.data)
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
}

/** Workspace + optional listener overlays. Empty brain stays empty (no niche seed). */
export async function listActiveLearningsForPrompt(input: {
  workspaceId: string
  listenerId?: string
}): Promise<Learning[]> {
  let workspace = await listWorkspaceLearnings(input.workspaceId)
  workspace = await archiveLegacyLogisticsSeedsIfNeeded(input.workspaceId, workspace)
  const listener = input.listenerId
    ? await listListenerLearnings(input.listenerId)
    : []
  const activeListener = listener.filter((row) => row.status === 'active')
  const activeWorkspace = workspace.filter((row) => row.status === 'active')
  // Listener overlays first so room-specific rules win in the compact block order.
  return [...activeListener, ...activeWorkspace]
}

/** Former auto-seed titles/rules — archive so non-logistics workspaces stay clean. */
const LEGACY_LOGISTICS_SEED_TITLES = new Set([
  'Shipper vs logistics brand',
  'Rider-seekers are not fleet ICPs',
])

function isLegacyLogisticsSeed(row: Learning): boolean {
  if (row.status !== 'active') return false
  if (LEGACY_LOGISTICS_SEED_TITLES.has(row.title)) return true
  return (
    row.source === 'agent' &&
    row.kind === 'role' &&
    /shipper|rider-seek|fleet\/ops|connect you with a courier/i.test(row.rule)
  )
}

async function archiveLegacyLogisticsSeedsIfNeeded(
  workspaceId: string,
  rows: Learning[],
): Promise<Learning[]> {
  const legacy = rows.filter(isLegacyLogisticsSeed)
  if (legacy.length === 0) return rows
  const stamp = nowIso()
  const next = rows.map((row) =>
    isLegacyLogisticsSeed(row)
      ? { ...row, status: 'archived' as const, updatedAt: stamp }
      : row,
  )
  await getKv().set(keys.workspaceLearnings(workspaceId), next)
  try {
    const { pruneLearningVectors } = await import('./learnings-memory')
    await pruneLearningVectors(workspaceId)
  } catch (error) {
    console.error('[learnings-repo] prune after legacy archive failed', {
      workspaceId,
      error: error instanceof Error ? error.message : String(error),
    })
  }
  return next
}

export async function saveLearning(learning: Learning): Promise<Learning> {
  const next = learningSchema.parse({ ...learning, updatedAt: nowIso() })
  if (next.scope === 'listener') {
    if (!next.listenerId) {
      throw new Error('listenerId required for listener-scoped learnings')
    }
    const rows = await listListenerLearnings(next.listenerId)
    const merged = upsertCapped(rows, next, MAX_ACTIVE_LISTENER)
    await getKv().set(keys.listenerLearnings(next.listenerId), merged)
    await indexLearningQuietly(next)
    return next
  }
  const rows = await listWorkspaceLearnings(next.workspaceId)
  const merged = upsertCapped(rows, next, MAX_ACTIVE_WORKSPACE)
  await getKv().set(keys.workspaceLearnings(next.workspaceId), merged)
  await indexLearningQuietly(next)
  return next
}

async function indexLearningQuietly(learning: Learning): Promise<void> {
  try {
    // Dynamic import avoids a load-time cycle with learnings-memory.
    const { pruneLearningVectors, syncLearningMemory } = await import('./learnings-memory')
    await syncLearningMemory(learning)
    await pruneLearningVectors(learning.workspaceId)
  } catch (error) {
    console.error('[learnings-repo] memory sync failed', {
      learningId: learning.id,
      error: error instanceof Error ? error.message : String(error),
    })
  }
}

export async function getLearning(
  workspaceId: string,
  learningId: string,
  listenerId?: string,
): Promise<Learning | null> {
  const workspace = await listWorkspaceLearnings(workspaceId)
  const found = workspace.find((row) => row.id === learningId)
  if (found) return found
  if (listenerId) {
    const listener = await listListenerLearnings(listenerId)
    return listener.find((row) => row.id === learningId) ?? null
  }
  return null
}

export async function archiveLearning(input: {
  workspaceId: string
  learningId: string
  listenerId?: string
}): Promise<Learning | null> {
  const existing = await getLearning(input.workspaceId, input.learningId, input.listenerId)
  if (!existing) return null
  return saveLearning({ ...existing, status: 'archived' })
}

export function createLearningInput(input: {
  workspaceId: string
  scope: Learning['scope']
  listenerId?: string
  kind: LearningKind
  title: string
  rule: string
  when?: string
  doInstead?: string
  source: Learning['source']
  evidence?: string
}): Learning {
  const stamp = nowIso()
  return learningSchema.parse({
    id: createId('lrn'),
    workspaceId: input.workspaceId,
    scope: input.scope,
    ...(input.scope === 'listener' && input.listenerId
      ? { listenerId: input.listenerId }
      : {}),
    status: 'active',
    kind: input.kind,
    title: input.title.slice(0, 80),
    rule: input.rule.slice(0, 280),
    ...(input.when ? { when: input.when.slice(0, 120) } : {}),
    ...(input.doInstead ? { doInstead: input.doInstead.slice(0, 200) } : {}),
    source: input.source,
    ...(input.evidence ? { evidence: input.evidence.slice(0, 400) } : {}),
    createdAt: stamp,
    updatedAt: stamp,
  })
}

function upsertCapped(rows: Learning[], next: Learning, maxActive: number): Learning[] {
  const without = rows.filter((row) => row.id !== next.id)
  const merged = [next, ...without]
  const active = merged.filter((row) => row.status === 'active')
  if (active.length <= maxActive) return merged
  // Archive oldest active beyond the cap (keep newest).
  const overflowIds = new Set(
    active
      .slice()
      .sort((a, b) => a.updatedAt.localeCompare(b.updatedAt))
      .slice(0, active.length - maxActive)
      .map((row) => row.id),
  )
  return merged.map((row) =>
    overflowIds.has(row.id) ? { ...row, status: 'archived' as const, updatedAt: nowIso() } : row,
  )
}

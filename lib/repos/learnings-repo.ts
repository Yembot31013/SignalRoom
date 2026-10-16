import { createId } from '@/lib/ids'
import { getKv } from '@/lib/kv'
import { nowIso, learningSchema, type Learning, type LearningKind } from '@/lib/schemas'
import { keys } from './keys'

const MAX_ACTIVE_WORKSPACE = 40
const MAX_ACTIVE_LISTENER = 15

const SEED_RULE =
  'Shippers (need-a-rider / bare A→B): skip Mind when ICP is fleet/ops — never invent courier intros. Logistics/Express brands are fleets — pitch the brief. Group welcome/onboarding staff naming this room → exclude.'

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

/** Workspace + optional listener overlays. Seeds a default rider-seeker rule once. */
export async function listActiveLearningsForPrompt(input: {
  workspaceId: string
  listenerId?: string
}): Promise<Learning[]> {
  let workspace = await listWorkspaceLearnings(input.workspaceId)
  if (workspace.length === 0) {
    workspace = [await seedDefaultWorkspaceLearning(input.workspaceId)]
  } else {
    workspace = await upgradeLegacyShipperSeedIfNeeded(input.workspaceId, workspace)
  }
  const listener = input.listenerId
    ? await listListenerLearnings(input.listenerId)
    : []
  const activeListener = listener.filter((row) => row.status === 'active')
  const activeWorkspace = workspace.filter((row) => row.status === 'active')
  // Listener overlays first so room-specific rules win in the compact block order.
  return [...activeListener, ...activeWorkspace]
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
    return next
  }
  const rows = await listWorkspaceLearnings(next.workspaceId)
  const merged = upsertCapped(rows, next, MAX_ACTIVE_WORKSPACE)
  await getKv().set(keys.workspaceLearnings(next.workspaceId), merged)
  return next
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

async function seedDefaultWorkspaceLearning(workspaceId: string): Promise<Learning> {
  const seed = createLearningInput({
    workspaceId,
    scope: 'workspace',
    kind: 'role',
    title: 'Shipper vs logistics brand',
    rule: SEED_RULE,
    when:
      'Shipper posts vs Logistics/Express brand posts vs group welcome/onboarding staff',
    doInstead:
      'Shipper → skip Mind. Fleet brand → pitch brief. Staff welcome naming this group → exclude',
    source: 'agent',
  })
  await getKv().set(keys.workspaceLearnings(workspaceId), [seed])
  return seed
}

/** Soft upgrade older shipper/fleet seed copy when it still pushes courier intros. */
async function upgradeLegacyShipperSeedIfNeeded(
  workspaceId: string,
  rows: Learning[],
): Promise<Learning[]> {
  const legacy = rows.find(
    (row) =>
      row.status === 'active' &&
      (row.title === 'Rider-seekers are not fleet ICPs' ||
        row.title === 'Shipper vs logistics brand' ||
        /never pitch dispatch software to them/i.test(row.rule) ||
        /soft referral/i.test(row.rule) ||
        /connect you with a courier/i.test(row.rule)),
  )
  if (!legacy) return rows
  if (legacy.rule === SEED_RULE) return rows
  const upgraded = await saveLearning({
    ...legacy,
    title: 'Shipper vs logistics brand',
    rule: SEED_RULE,
    when:
      'Shipper posts vs Logistics/Express brand posts vs group welcome/onboarding staff',
    doInstead:
      'Shipper → skip Mind. Fleet brand → pitch brief. Staff welcome naming this group → exclude',
  })
  return rows.map((row) => (row.id === upgraded.id ? upgraded : row))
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

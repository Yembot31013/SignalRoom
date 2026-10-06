import { AppError } from '@/lib/errors'
import { createId } from '@/lib/ids'
import { getKv } from '@/lib/kv'
import {
  listenerSchema,
  listenerWizardDraftSchema,
  nowIso,
  slugify,
  type Listener,
  type ListenerWizardDraft,
} from '@/lib/schemas'
import { keys } from './keys'
import { parseStored } from './parse'

export async function getListener(id: string): Promise<Listener | null> {
  const raw = await getKv().get(keys.listener(id))
  if (raw === null) return null
  return parseStored(listenerSchema, raw, 'listener')
}

export async function requireListener(id: string): Promise<Listener> {
  const listener = await getListener(id)
  if (!listener) throw new AppError('not_found', 'Listener not found')
  return listener
}

export async function listListenersByGroup(
  channel: Listener['channel'],
  groupId: string,
): Promise<Listener[]> {
  const ids = await listListenerIdsByGroup(channel, groupId)
  if (ids.length === 0) return []
  const listeners: Listener[] = []
  for (const id of ids) {
    const listener = await getListener(id)
    if (listener) listeners.push(listener)
  }
  return listeners.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
}

/** Active listeners only — cheap empty short-circuit for webhook ingress. */
export async function listActiveListenersByGroup(
  channel: Listener['channel'],
  groupId: string,
): Promise<Listener[]> {
  const ids = await listListenerIdsByGroup(channel, groupId)
  if (ids.length === 0) return []
  const listeners: Listener[] = []
  for (const id of ids) {
    const listener = await getListener(id)
    if (listener?.status === 'active') listeners.push(listener)
  }
  return listeners.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
}

async function listListenerIdsByGroup(
  channel: Listener['channel'],
  groupId: string,
): Promise<string[]> {
  const kv = getKv()
  const fromSet = await kv.smembers(keys.listenersByGroup(channel, groupId))
  if (fromSet.length > 0) return fromSet
  // Legacy single-id key only when the set is empty.
  const legacy = await kv.get(keys.listenerByGroup(channel, groupId))
  return typeof legacy === 'string' && legacy ? [legacy] : []
}

/** @deprecated Prefer listListenersByGroup — same group can host multiple purposes. */
export async function getListenerByGroup(
  channel: Listener['channel'],
  groupId: string,
): Promise<Listener | null> {
  const listeners = await listListenersByGroup(channel, groupId)
  return listeners[0] ?? null
}

export async function getListenerBySlug(
  workspaceId: string,
  slug: string,
): Promise<Listener | null> {
  const id = await getKv().get(keys.listenerBySlug(workspaceId, slug))
  if (typeof id !== 'string') return null
  return getListener(id)
}

export async function listListeners(workspaceId: string): Promise<Listener[]> {
  const ids = await getKv().smembers(keys.workspaceListeners(workspaceId))
  const listeners: Listener[] = []
  for (const id of ids) {
    const listener = await getListener(id)
    if (listener) listeners.push(listener)
  }
  return listeners.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
}

export async function saveListener(listener: Listener): Promise<Listener> {
  const next = listenerSchema.parse({ ...listener, updatedAt: nowIso() })
  const kv = getKv()
  await kv.set(keys.listener(next.id), next)
  await kv.set(keys.listenerBySlug(next.workspaceId, next.slug), next.id)
  await kv.sadd(keys.workspaceListeners(next.workspaceId), next.id)
  if (next.groupId) {
    await kv.sadd(keys.listenersByGroup(next.channel, next.groupId), next.id)
    await kv.set(keys.listenerByGroup(next.channel, next.groupId), next.id)
  }
  return next
}

export async function createListener(input: Omit<Listener, 'id' | 'createdAt' | 'updatedAt' | 'slug' | 'activeStreamId'> & {
  slug?: string
}): Promise<Listener> {
  const listener: Listener = {
    ...input,
    id: createId('lsn'),
    slug: input.slug ?? slugify(input.name),
    activeStreamId: null,
    createdAt: nowIso(),
    updatedAt: nowIso(),
  }
  return saveListener(listener)
}

export async function getWizardDraft(userId: string): Promise<ListenerWizardDraft | null> {
  const raw = await getKv().get(keys.listenerWizard(userId))
  if (raw === null) return null
  const migrated =
    typeof raw === 'object' && raw !== null && !Array.isArray(raw) && 'step' in raw
      ? {
          ...raw,
          // Legacy wizard had a "first message in the group" step — we never post in-group.
          step: (raw as { step?: unknown }).step === 'first-message' ? 'review' : (raw as { step: unknown }).step,
        }
      : raw
  return parseStored(listenerWizardDraftSchema, migrated, 'wizard draft')
}

export async function saveWizardDraft(
  draft: ListenerWizardDraft,
): Promise<ListenerWizardDraft> {
  const next = listenerWizardDraftSchema.parse({ ...draft, updatedAt: nowIso() })
  await getKv().set(keys.listenerWizard(draft.ownerUserId), next)
  return next
}

export async function clearWizardDraft(userId: string): Promise<void> {
  await getKv().del(keys.listenerWizard(userId))
}

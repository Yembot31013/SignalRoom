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

export async function getListenerByGroup(
  channel: Listener['channel'],
  groupId: string,
): Promise<Listener | null> {
  const id = await getKv().get(keys.listenerByGroup(channel, groupId))
  if (typeof id !== 'string') return null
  return getListener(id)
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
  return parseStored(listenerWizardDraftSchema, raw, 'wizard draft')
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

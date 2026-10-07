import { jidToHandle } from '@/lib/channels/wassender-parse'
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

/** Pause stops webhook ingest; resume restores active listening. */
export async function setListenerStatus(
  listenerId: string,
  status: string,
): Promise<Listener> {
  if (status !== 'active' && status !== 'paused') {
    throw new AppError('validation', 'Listener status must be active or paused.')
  }
  const listener = await requireListener(listenerId)
  if (listener.status !== 'active' && listener.status !== 'paused') {
    throw new AppError(
      'validation',
      `Cannot change status from “${listener.status}”. Only active or paused listeners can be toggled.`,
    )
  }
  return saveListener({ ...listener, status })
}

/** Remove a listener and its roster / conversation / artifacts / owned targeting. */
export async function deleteListener(listenerId: string): Promise<void> {
  const listener = await getListener(listenerId)
  if (!listener) return

  const kv = getKv()
  const memberIds = await kv.smembers(keys.listenerMembers(listenerId))
  for (const memberId of memberIds) {
    const member = await getKv().get(keys.member(memberId))
    if (member && typeof member === 'object' && member !== null && 'channelUserId' in member) {
      const handle = String((member as { channelUserId?: unknown }).channelUserId ?? '')
      if (handle) await kv.del(keys.memberByHandle(listenerId, handle))
    }
    await kv.del(keys.member(memberId))
  }
  await kv.del(keys.listenerMembers(listenerId))
  await kv.del(keys.listenerConversation(listenerId))

  const artifactIds = await kv.smembers(keys.listenerArtifacts(listenerId))
  for (const artifactId of artifactIds) {
    await kv.del(keys.artifact(artifactId))
  }
  await kv.del(keys.listenerArtifacts(listenerId))

  if (listener.targetingScopeId) {
    const scopeRaw = await kv.get(keys.targeting(listener.targetingScopeId))
    if (
      scopeRaw &&
      typeof scopeRaw === 'object' &&
      scopeRaw !== null &&
      'isDefault' in scopeRaw &&
      (scopeRaw as { isDefault?: unknown }).isDefault !== true &&
      'listenerId' in scopeRaw &&
      (scopeRaw as { listenerId?: unknown }).listenerId === listenerId
    ) {
      await kv.del(keys.targeting(listener.targetingScopeId))
      await kv.srem(keys.workspaceTargeting(listener.workspaceId), listener.targetingScopeId)
    }
  }

  // Drop leads born from this listener (and their handle / system-DM indexes).
  const leadIds = await kv.smembers(keys.workspaceLeads(listener.workspaceId))
  for (const leadId of leadIds) {
    const leadRaw = await kv.get(keys.lead(leadId))
    if (
      !leadRaw ||
      typeof leadRaw !== 'object' ||
      leadRaw === null ||
      !('listenerId' in leadRaw) ||
      (leadRaw as { listenerId?: unknown }).listenerId !== listenerId
    ) {
      continue
    }
    const channel =
      'channel' in leadRaw && typeof (leadRaw as { channel?: unknown }).channel === 'string'
        ? ((leadRaw as { channel: 'whatsapp' | 'telegram' }).channel)
        : listener.channel
    const phone =
      'phone' in leadRaw && typeof (leadRaw as { phone?: unknown }).phone === 'string'
        ? (leadRaw as { phone: string }).phone
        : ''
    const handleField =
      'handle' in leadRaw && typeof (leadRaw as { handle?: unknown }).handle === 'string'
        ? (leadRaw as { handle: string }).handle
        : ''
    const handle = jidToHandle(phone.trim() || handleField.trim())
    if (handle) {
      const byHandle = await kv.get(keys.leadByHandle(channel, handle))
      if (byHandle === leadId) await kv.del(keys.leadByHandle(channel, handle))
      const systemDm = await kv.get(keys.systemDmInitiated(channel, handle))
      if (systemDm === leadId) await kv.del(keys.systemDmInitiated(channel, handle))
    }
    await kv.del(keys.lead(leadId))
    await kv.srem(keys.workspaceLeads(listener.workspaceId), leadId)
  }

  if (listener.groupId) {
    await kv.srem(keys.listenersByGroup(listener.channel, listener.groupId), listenerId)
    const legacy = await kv.get(keys.listenerByGroup(listener.channel, listener.groupId))
    if (legacy === listenerId) {
      const remaining = await kv.smembers(keys.listenersByGroup(listener.channel, listener.groupId))
      if (remaining[0]) {
        await kv.set(keys.listenerByGroup(listener.channel, listener.groupId), remaining[0])
      } else {
        await kv.del(keys.listenerByGroup(listener.channel, listener.groupId))
      }
    }
  }

  await kv.del(keys.listenerBySlug(listener.workspaceId, listener.slug))
  await kv.srem(keys.workspaceListeners(listener.workspaceId), listenerId)
  await kv.del(keys.listener(listenerId))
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

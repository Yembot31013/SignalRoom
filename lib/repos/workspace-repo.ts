import { AppError } from '@/lib/errors'
import { createId } from '@/lib/ids'
import { getKv } from '@/lib/kv'
import { nowIso, slugify, workspaceSchema, type Workspace } from '@/lib/schemas'
import { keys } from './keys'
import { parseStored } from './parse'
import { getListener } from './listener-repo'
import { listConnections } from './connection-repo'

export async function getWorkspace(id: string): Promise<Workspace | null> {
  const raw = await getKv().get(keys.workspace(id))
  if (raw === null) return null
  return parseStored(workspaceSchema, raw, 'workspace')
}

export async function requireWorkspace(id: string): Promise<Workspace> {
  const workspace = await getWorkspace(id)
  if (!workspace) throw new AppError('not_found', 'Workspace not found')
  return workspace
}

export async function listWorkspacesForUser(userId: string): Promise<Workspace[]> {
  const ids = await getKv().smembers(keys.userWorkspaces(userId))
  const workspaces: Workspace[] = []
  for (const id of ids) {
    const workspace = await getWorkspace(id)
    if (workspace) workspaces.push(workspace)
  }
  return workspaces.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
}

export async function saveWorkspace(workspace: Workspace): Promise<Workspace> {
  const next = workspaceSchema.parse({ ...workspace, updatedAt: nowIso() })
  const kv = getKv()
  await kv.set(keys.workspace(next.id), next)
  await kv.set(keys.workspaceBySlug(next.slug), next.id)
  await kv.sadd(keys.userWorkspaces(next.ownerUserId), next.id)
  return next
}

export async function createWorkspace(input: {
  ownerUserId: string
  name: string
  websiteUrl: string
  defaultModelId: string
  docs: Workspace['docs']
}): Promise<Workspace> {
  const workspace: Workspace = {
    id: createId('ws'),
    ownerUserId: input.ownerUserId,
    slug: slugify(input.name),
    name: input.name,
    websiteUrl: input.websiteUrl,
    status: 'generating',
    defaultModelId: input.defaultModelId,
    docs: input.docs,
    createdAt: nowIso(),
    updatedAt: nowIso(),
  }
  const saved = await saveWorkspace(workspace)
  await getKv().set(keys.userCurrentWorkspace(input.ownerUserId), saved.id)
  return saved
}

export async function deleteWorkspace(userId: string, workspaceId: string): Promise<void> {
  const workspace = await requireWorkspace(workspaceId)
  if (workspace.ownerUserId !== userId) {
    throw new AppError('forbidden', 'You do not own this workspace')
  }
  const kv = getKv()
  const listenerIds = await kv.smembers(keys.workspaceListeners(workspaceId))
  for (const listenerId of listenerIds) {
    const listener = await getListener(listenerId)
    if (listener) {
      await kv.del(keys.listenerBySlug(workspaceId, listener.slug))
    }
    const memberIds = await kv.smembers(keys.listenerMembers(listenerId))
    for (const memberId of memberIds) {
      await kv.del(keys.member(memberId))
    }
    await kv.del(keys.listenerMembers(listenerId))
    await kv.del(keys.listenerConversation(listenerId))
    await kv.del(keys.listener(listenerId))
  }
  const leadIds = await kv.smembers(keys.workspaceLeads(workspaceId))
  for (const leadId of leadIds) {
    await kv.del(keys.lead(leadId))
  }
  const targetingIds = await kv.smembers(keys.workspaceTargeting(workspaceId))
  for (const targetingId of targetingIds) {
    await kv.del(keys.targeting(targetingId))
  }
  const connections = await listConnections(workspaceId)
  for (const connection of connections) {
    await kv.del(keys.connection(connection.id))
    await kv.del(keys.connectionByChannel(workspaceId, connection.channel))
  }
  await kv.del(keys.workspaceListeners(workspaceId))
  await kv.del(keys.workspaceLeads(workspaceId))
  await kv.del(keys.workspaceTargeting(workspaceId))
  await kv.del(keys.workspaceDocs(workspaceId))
  await kv.del(keys.workspaceConnections(workspaceId))
  await kv.del(keys.workspaceSends(workspaceId))
  await kv.del(keys.workspace(workspaceId))
  await kv.del(keys.workspaceBySlug(workspace.slug))
  await kv.srem(keys.userWorkspaces(userId), workspaceId)
  const current = await kv.get(keys.userCurrentWorkspace(userId))
  if (current === workspaceId) {
    const remaining = await listWorkspacesForUser(userId)
    if (remaining[0]) {
      await kv.set(keys.userCurrentWorkspace(userId), remaining[0].id)
    } else {
      await kv.del(keys.userCurrentWorkspace(userId))
    }
  }
}

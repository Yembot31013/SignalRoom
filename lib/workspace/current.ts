import { AppError } from '@/lib/errors'
import { getKv } from '@/lib/kv'
import { getWorkspace, listWorkspacesForUser } from '@/lib/repos'
import { keys } from '@/lib/repos/keys'
import type { Workspace } from '@/lib/schemas'

export async function getCurrentWorkspace(userId: string): Promise<Workspace | null> {
  const kv = getKv()
  const selectedId = await kv.get(keys.userCurrentWorkspace(userId))
  if (typeof selectedId === 'string') {
    const selected = await getWorkspace(selectedId)
    if (selected && selected.ownerUserId === userId) return selected
  }
  const workspaces = await listWorkspacesForUser(userId)
  const fallback = workspaces[0] ?? null
  if (fallback) {
    await kv.set(keys.userCurrentWorkspace(userId), fallback.id)
  }
  return fallback
}

export async function setCurrentWorkspace(userId: string, workspaceId: string): Promise<Workspace> {
  const workspace = await getWorkspace(workspaceId)
  if (!workspace || workspace.ownerUserId !== userId) {
    throw new AppError('not_found', 'Workspace not found')
  }
  await getKv().set(keys.userCurrentWorkspace(userId), workspace.id)
  return workspace
}

export async function requireCurrentWorkspace(userId: string): Promise<Workspace> {
  const workspace = await getCurrentWorkspace(userId)
  if (!workspace) {
    throw new AppError('not_found', 'No workspace yet. Generate one from a product URL first.')
  }
  return workspace
}

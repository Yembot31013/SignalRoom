import { getKv } from '@/lib/kv'
import { targetingScopeSchema, type TargetingScope } from '@/lib/schemas'
import { keys } from './keys'
import { parseStored } from './parse'

export async function listTargetingScopes(workspaceId: string): Promise<TargetingScope[]> {
  const ids = await getKv().smembers(keys.workspaceTargeting(workspaceId))
  const scopes: TargetingScope[] = []
  for (const id of ids) {
    const raw = await getKv().get(keys.targeting(id))
    if (raw === null) continue
    scopes.push(parseStored(targetingScopeSchema, raw, 'targeting'))
  }
  return scopes
}

export async function getTargetingScope(id: string): Promise<TargetingScope | null> {
  const raw = await getKv().get(keys.targeting(id))
  if (raw === null) return null
  return parseStored(targetingScopeSchema, raw, 'targeting')
}

export async function getDefaultTargetingScope(workspaceId: string): Promise<TargetingScope | null> {
  const scopes = await listTargetingScopes(workspaceId)
  return scopes.find((scope) => scope.isDefault) ?? scopes[0] ?? null
}

export async function saveTargetingScope(scope: TargetingScope): Promise<TargetingScope> {
  const next = targetingScopeSchema.parse(scope)
  const kv = getKv()
  await kv.set(keys.targeting(next.id), next)
  await kv.sadd(keys.workspaceTargeting(next.workspaceId), next.id)
  return next
}

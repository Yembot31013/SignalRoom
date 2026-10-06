import { getKv } from '@/lib/kv'
import { listenerArtifactSchema, type ListenerArtifact } from '@/lib/schemas'
import { keys } from './keys'
import { parseStored } from './parse'

export async function getArtifact(id: string): Promise<ListenerArtifact | null> {
  const raw = await getKv().get(keys.artifact(id))
  if (raw === null) return null
  return parseStored(listenerArtifactSchema, raw, 'artifact')
}

export async function listArtifacts(listenerId: string): Promise<ListenerArtifact[]> {
  const ids = await getKv().smembers(keys.listenerArtifacts(listenerId))
  const rows: ListenerArtifact[] = []
  for (const id of ids) {
    const artifact = await getArtifact(id)
    if (artifact) rows.push(artifact)
  }
  return rows.sort((a, b) => b.createdAt.localeCompare(a.createdAt))
}

export async function saveArtifact(artifact: ListenerArtifact): Promise<ListenerArtifact> {
  const next = listenerArtifactSchema.parse(artifact)
  const kv = getKv()
  await kv.set(keys.artifact(next.id), next)
  await kv.sadd(keys.listenerArtifacts(next.listenerId), next.id)
  return next
}

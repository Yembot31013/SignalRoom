import { getKv } from '@/lib/kv'
import { keys } from '@/lib/repos/keys'
import {
  isDueForDelivery,
  shouldTrackInDueIndex,
} from '@/lib/schedule/due-send-policy'
import { nowIso, scheduledSendSchema, type ScheduledSend } from '@/lib/schemas'

export async function getScheduledSend(id: string): Promise<ScheduledSend | null> {
  const raw = await getKv().get(keys.send(id))
  if (!raw) return null
  const parsed = scheduledSendSchema.safeParse(raw)
  return parsed.success ? parsed.data : null
}

export async function saveScheduledSend(send: ScheduledSend): Promise<ScheduledSend> {
  const stamped: ScheduledSend = {
    ...send,
    updatedAt: send.updatedAt ?? nowIso(),
  }
  const next = scheduledSendSchema.parse(stamped)
  const kv = getKv()
  await kv.set(keys.send(next.id), next)
  await kv.sadd(keys.workspaceSends(next.workspaceId), next.id)
  // Keep `sending` in the due index so a crash mid-flight can be recovered.
  if (shouldTrackInDueIndex(next.status)) {
    await kv.sadd(keys.sendDue(), next.id)
  } else {
    await kv.srem(keys.sendDue(), next.id)
  }
  return next
}

export async function listWorkspaceSends(workspaceId: string): Promise<ScheduledSend[]> {
  const kv = getKv()
  const ids = await kv.smembers(keys.workspaceSends(workspaceId))
  const rows = await Promise.all(ids.map((id) => getScheduledSend(id)))
  return rows
    .filter((row): row is ScheduledSend => Boolean(row))
    .sort((a, b) => Date.parse(a.notBefore) - Date.parse(b.notBefore))
}

export async function listDueSends(limit = 40): Promise<ScheduledSend[]> {
  const kv = getKv()
  const now = Date.now()
  const ids = await kv.smembers(keys.sendDue())
  const rows = await Promise.all(ids.map((id) => getScheduledSend(id)))
  return rows
    .filter((row): row is ScheduledSend => Boolean(row))
    .filter((row) => isDueForDelivery(row, now))
    .sort((a, b) => Date.parse(a.notBefore) - Date.parse(b.notBefore))
    .slice(0, limit)
}

import { getKv } from '@/lib/kv'
import {
  huntJobSchema,
  nowIso,
  type HuntJob,
  type HuntJobStatus,
} from '@/lib/schemas'
import { keys } from './keys'

export async function getListenerHuntJob(listenerId: string): Promise<HuntJob | null> {
  const raw = await getKv().get(keys.listenerHuntJob(listenerId))
  if (!raw) return null
  const parsed = huntJobSchema.safeParse(raw)
  return parsed.success ? parsed.data : null
}

export async function saveHuntJob(job: HuntJob): Promise<HuntJob> {
  const next = huntJobSchema.parse({ ...job, updatedAt: nowIso() })
  await getKv().set(keys.listenerHuntJob(next.listenerId), next)
  if (next.status === 'queued' || next.status === 'running') {
    await getKv().sadd(keys.huntJobQueue(), next.listenerId)
  } else {
    await getKv().srem(keys.huntJobQueue(), next.listenerId)
  }
  return next
}

export async function clearListenerHuntJob(listenerId: string): Promise<void> {
  await getKv().del(keys.listenerHuntJob(listenerId))
  await getKv().srem(keys.huntJobQueue(), listenerId)
}

export async function listHuntJobQueue(): Promise<string[]> {
  return getKv().smembers(keys.huntJobQueue())
}

export function isActiveHuntStatus(status: HuntJobStatus): boolean {
  return status === 'queued' || status === 'running'
}

import { Redis } from '@upstash/redis'
import { getEnv, isDemoMode } from '@/lib/env'
import { MemoryKvStore, type KvStore } from './types'
import { UpstashKvStore } from './upstash'

let memoryStore: MemoryKvStore | undefined
let redisStore: KvStore | undefined

export function getKv(): KvStore {
  const env = getEnv()
  if (isDemoMode(env) || env.NODE_ENV === 'test' || !env.UPSTASH_REDIS_REST_URL) {
    if (!memoryStore) memoryStore = new MemoryKvStore()
    return memoryStore
  }
  if (!redisStore) {
    redisStore = new UpstashKvStore(Redis.fromEnv())
  }
  return redisStore
}

export function getMemoryKv(): MemoryKvStore {
  if (!memoryStore) memoryStore = new MemoryKvStore()
  return memoryStore
}

export function resetKvForTests(): void {
  memoryStore?.clear()
  memoryStore = undefined
  redisStore = undefined
}

export type { KvStore } from './types'
export { MemoryKvStore } from './types'

import { Redis } from '@upstash/redis'
import { getEnv, isTestRuntime } from '@/lib/env'
import { MemoryKvStore, type KvStore } from './types'
import { UpstashKvStore } from './upstash'

let memoryStore: MemoryKvStore | undefined
let redisStore: KvStore | undefined

export function getKv(): KvStore {
  const env = getEnv()
  if (isTestRuntime(env)) {
    if (!memoryStore) memoryStore = new MemoryKvStore()
    return memoryStore
  }
  if (!env.UPSTASH_REDIS_REST_URL || !env.UPSTASH_REDIS_REST_TOKEN) {
    throw new Error(
      'Upstash Redis is required. Set UPSTASH_REDIS_REST_URL and UPSTASH_REDIS_REST_TOKEN.',
    )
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

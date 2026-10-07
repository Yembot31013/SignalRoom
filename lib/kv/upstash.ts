import { Redis } from '@upstash/redis'
import type { KvSetOptions, KvStore } from './types'

export class UpstashKvStore implements KvStore {
  constructor(private readonly redis: Redis) {}

  async get(key: string): Promise<unknown> {
    return this.redis.get(key)
  }

  async mget(keys: string[]): Promise<unknown[]> {
    if (keys.length === 0) return []
    const values = await this.redis.mget(...keys)
    return Array.isArray(values) ? values : []
  }

  async set(key: string, value: unknown, options?: KvSetOptions): Promise<boolean> {
    if (options?.ex !== undefined && options.nx) {
      const result = await this.redis.set(key, value, { ex: options.ex, nx: true })
      return result === 'OK'
    }
    if (options?.ex !== undefined) {
      const result = await this.redis.set(key, value, { ex: options.ex })
      return result === 'OK'
    }
    if (options?.nx) {
      const result = await this.redis.set(key, value, { nx: true })
      return result === 'OK'
    }
    const result = await this.redis.set(key, value)
    return result === 'OK'
  }

  async del(key: string): Promise<void> {
    await this.redis.del(key)
  }

  async sadd(key: string, member: string): Promise<void> {
    await this.redis.sadd(key, member)
  }

  async srem(key: string, member: string): Promise<void> {
    await this.redis.srem(key, member)
  }

  async smembers(key: string): Promise<string[]> {
    const members = await this.redis.smembers(key)
    return members.map(String)
  }

  async incr(key: string): Promise<number> {
    return this.redis.incr(key)
  }

  async expire(key: string, seconds: number): Promise<void> {
    await this.redis.expire(key, seconds)
  }

  async ttl(key: string): Promise<number> {
    return this.redis.ttl(key)
  }
}

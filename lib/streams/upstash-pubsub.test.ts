import { afterEach, describe, expect, it } from 'vitest'
import {
  createUpstashPublisher,
  createUpstashSubscriber,
  pubsubListKey,
  type RedisPubSubClient,
} from '@/lib/streams/upstash-pubsub'

class MemoryRedisPubSub implements RedisPubSubClient {
  readonly kv = new Map<string, string>()
  readonly lists = new Map<string, string[]>()
  readonly expirations = new Map<string, number>()

  async get(key: string): Promise<unknown> {
    return this.kv.get(key) ?? null
  }

  async set(key: string, value: string, options?: { ex?: number }): Promise<unknown> {
    this.kv.set(key, value)
    if (options?.ex !== undefined) this.expirations.set(key, options.ex)
    else this.expirations.delete(key)
    return 'OK'
  }

  async incr(key: string): Promise<number> {
    const next = Number(this.kv.get(key) ?? 0) + 1
    this.kv.set(key, String(next))
    return next
  }

  async rpush(key: string, ...values: string[]): Promise<number> {
    const list = this.lists.get(key) ?? []
    list.push(...values)
    this.lists.set(key, list)
    return list.length
  }

  async lpop<T = string>(key: string, count = 1): Promise<T | T[] | null> {
    const list = this.lists.get(key) ?? []
    if (list.length === 0) return null
    const taken = list.splice(0, count) as T[]
    this.lists.set(key, list)
    return count === 1 ? (taken[0] ?? null) : taken
  }

  async expire(key: string, seconds: number): Promise<number> {
    this.expirations.set(key, seconds)
    return 1
  }
}

describe('Upstash list pub/sub adapters', () => {
  const clients: Array<{ subscriber: ReturnType<typeof createUpstashSubscriber>; channel: string }> =
    []

  afterEach(async () => {
    await Promise.all(clients.map((row) => row.subscriber.unsubscribe(row.channel)))
    clients.length = 0
  })

  it('maps EX to Upstash ex on set', async () => {
    const redis = new MemoryRedisPubSub()
    const publisher = createUpstashPublisher(redis)
    await publisher.set('sentinel', '1', { EX: 86_400 })
    expect(redis.kv.get('sentinel')).toBe('1')
    expect(redis.expirations.get('sentinel')).toBe(86_400)
  })

  it('delivers published messages to a subscriber', async () => {
    const redis = new MemoryRedisPubSub()
    const publisher = createUpstashPublisher(redis)
    const subscriber = createUpstashSubscriber(redis, { pollMs: 10 })
    const channel = 'chunk:test'
    clients.push({ subscriber, channel })

    const received: string[] = []
    await subscriber.subscribe(channel, (message) => {
      received.push(message)
    })
    await publisher.publish(channel, 'hello')

    await expect.poll(() => received, { timeout: 1_000 }).toEqual(['hello'])
    expect(redis.lists.get(pubsubListKey(channel)) ?? []).toEqual([])
  })
})

import type { Publisher, Subscriber } from 'resumable-stream/generic'

/** Narrow Redis surface used for resumable-stream over Upstash REST (no SUBSCRIBE). */
export type RedisPubSubClient = {
  get: (key: string) => Promise<unknown>
  set: (key: string, value: string, options?: { ex?: number }) => Promise<unknown>
  incr: (key: string) => Promise<number>
  rpush: (key: string, ...values: string[]) => Promise<number>
  lpop: <T = string>(key: string, count?: number) => Promise<T | T[] | null>
  expire: (key: string, seconds: number) => Promise<number>
}

const LIST_TTL_SECONDS = 60 * 60

export function pubsubListKey(channel: string): string {
  return `rs:pubsub:${channel}`
}

export function createUpstashPublisher(client: RedisPubSubClient): Publisher {
  return {
    connect: async () => undefined,
    publish: async (channel, message) => {
      const key = pubsubListKey(channel)
      await client.rpush(key, message)
      await client.expire(key, LIST_TTL_SECONDS)
      return 1
    },
    set: async (key, value, options) => {
      if (options?.EX !== undefined) {
        await client.set(key, value, { ex: options.EX })
      } else {
        await client.set(key, value)
      }
      return 'OK'
    },
    get: async (key) => {
      const value = await client.get(key)
      if (value === null || value === undefined) return null
      if (typeof value === 'string' || typeof value === 'number') return value
      return String(value)
    },
    incr: async (key) => client.incr(key),
  }
}

export function createUpstashSubscriber(
  client: RedisPubSubClient,
  options?: { pollMs?: number },
): Subscriber {
  const pollMs = options?.pollMs ?? 150
  const controllers = new Map<string, AbortController>()

  return {
    connect: async () => undefined,
    subscribe: async (channel, callback) => {
      controllers.get(channel)?.abort()
      const controller = new AbortController()
      controllers.set(channel, controller)
      void pollChannel(client, channel, callback, pollMs, controller.signal)
    },
    unsubscribe: async (channel) => {
      controllers.get(channel)?.abort()
      controllers.delete(channel)
    },
  }
}

async function pollChannel(
  client: RedisPubSubClient,
  channel: string,
  callback: (message: string) => void,
  pollMs: number,
  signal: AbortSignal,
): Promise<void> {
  while (!signal.aborted) {
    const items = await drainList(client, channel)
    for (const item of items) {
      callback(item)
    }
    await sleep(pollMs, signal)
  }
}

async function drainList(client: RedisPubSubClient, channel: string): Promise<string[]> {
  const popped = await client.lpop<string>(pubsubListKey(channel), 64)
  if (popped === null || popped === undefined) return []
  const rows = Array.isArray(popped) ? popped : [popped]
  return rows.map((row) => (typeof row === 'string' ? row : String(row)))
}

function sleep(ms: number, signal: AbortSignal): Promise<void> {
  if (signal.aborted) return Promise.resolve()
  return new Promise((resolve) => {
    const timer = setTimeout(resolve, ms)
    signal.addEventListener(
      'abort',
      () => {
        clearTimeout(timer)
        resolve()
      },
      { once: true },
    )
  })
}

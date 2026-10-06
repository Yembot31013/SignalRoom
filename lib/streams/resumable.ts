import { Redis } from '@upstash/redis'
import { createResumableStreamContext, type ResumableStreamContext } from 'resumable-stream/generic'
import {
  createUpstashPublisher,
  createUpstashSubscriber,
  type RedisPubSubClient,
} from '@/lib/streams/upstash-pubsub'

export function createAgentStreamContext(
  waitUntil: ((promise: Promise<unknown>) => void) | null,
): ResumableStreamContext {
  const client = wrapUpstashRedis(Redis.fromEnv())
  return createResumableStreamContext({
    waitUntil,
    keyPrefix: 'signalroom',
    publisher: createUpstashPublisher(client),
    subscriber: createUpstashSubscriber(client),
  })
}

function wrapUpstashRedis(redis: Redis): RedisPubSubClient {
  return {
    get: (key) => redis.get(key),
    set: async (key, value, options) => {
      if (options?.ex !== undefined) {
        return redis.set(key, value, { ex: options.ex })
      }
      return redis.set(key, value)
    },
    incr: (key) => redis.incr(key),
    rpush: (key, ...values) => redis.rpush(key, ...values),
    lpop: (key, count) => redis.lpop(key, count),
    expire: (key, seconds) => redis.expire(key, seconds),
  }
}

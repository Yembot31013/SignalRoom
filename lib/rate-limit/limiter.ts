import { getEnv } from '@/lib/env'
import { getKv } from '@/lib/kv'
import { keys } from '@/lib/repos/keys'
import type { Channel } from '@/lib/schemas'
import { resolveRateLimitPlan, type RateLimitPlan } from './plans'

export type RateLimitDecision =
  | { allowed: true; retryAt: null }
  | { allowed: false; retryAt: string; reason: 'minute' | 'day' | 'group-cap' | 'gap' }

function minuteBucket(now: Date): string {
  return `${now.getUTCFullYear()}${String(now.getUTCMonth() + 1).padStart(2, '0')}${String(now.getUTCDate()).padStart(2, '0')}${String(now.getUTCHours()).padStart(2, '0')}${String(now.getUTCMinutes()).padStart(2, '0')}`
}

function dayBucket(now: Date): string {
  return `${now.getUTCFullYear()}${String(now.getUTCMonth() + 1).padStart(2, '0')}${String(now.getUTCDate()).padStart(2, '0')}`
}

export function planForChannel(channel: Channel): RateLimitPlan {
  const env = getEnv()
  if (channel === 'whatsapp') {
    return resolveRateLimitPlan('whatsapp', env.WASSENDER_PLAN, {
      msgsPerMinute: env.WASSENDER_MSGS_PER_MINUTE,
      msgsPerDay: env.WASSENDER_MSGS_PER_DAY,
      dmMinGapMs: env.WASSENDER_DM_MIN_GAP_MS,
      groupDailyDmCap: env.WASSENDER_GROUP_DAILY_DM_CAP,
    })
  }
  return resolveRateLimitPlan('telegram', env.TELEGRAM_PLAN, {
    msgsPerMinute: env.TELEGRAM_MSGS_PER_MINUTE,
    msgsPerDay: env.TELEGRAM_MSGS_PER_DAY,
    dmMinGapMs: env.TELEGRAM_DM_MIN_GAP_MS,
    groupDailyDmCap: env.TELEGRAM_GROUP_DAILY_DM_CAP,
  })
}

export async function evaluateSendLimit(input: {
  workspaceId: string
  channel: Channel
  listenerId: string
  lastSentAtMs?: number
  now?: Date
}): Promise<RateLimitDecision> {
  const now = input.now ?? new Date()
  const plan = planForChannel(input.channel)
  const kv = getKv()
  const minuteKey = keys.rateWindow(
    `${input.workspaceId}:${input.channel}:min`,
    minuteBucket(now),
  )
  const dayKey = keys.rateWindow(`${input.workspaceId}:${input.channel}:day`, dayBucket(now))
  const groupKey = keys.rateWindow(
    `${input.listenerId}:group-dm`,
    dayBucket(now),
  )

  const [minuteCount, dayCount, groupCount] = await Promise.all([
    kv.get(minuteKey),
    kv.get(dayKey),
    kv.get(groupKey),
  ])

  const minutes = typeof minuteCount === 'number' ? minuteCount : 0
  const days = typeof dayCount === 'number' ? dayCount : 0
  const groups = typeof groupCount === 'number' ? groupCount : 0

  if (minutes >= plan.msgsPerMinute) {
    const retry = new Date(now)
    retry.setUTCSeconds(0, 0)
    retry.setUTCMinutes(retry.getUTCMinutes() + 1)
    return { allowed: false, retryAt: retry.toISOString(), reason: 'minute' }
  }
  if (days >= plan.msgsPerDay) {
    const retry = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1))
    return { allowed: false, retryAt: retry.toISOString(), reason: 'day' }
  }
  if (groups >= plan.groupDailyDmCap) {
    const retry = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1))
    return { allowed: false, retryAt: retry.toISOString(), reason: 'group-cap' }
  }
  if (input.lastSentAtMs !== undefined) {
    const earliest = input.lastSentAtMs + plan.dmMinGapMs
    if (earliest > now.getTime()) {
      return { allowed: false, retryAt: new Date(earliest).toISOString(), reason: 'gap' }
    }
  }
  return { allowed: true, retryAt: null }
}

export async function recordSend(input: {
  workspaceId: string
  channel: Channel
  listenerId: string
  now?: Date
}): Promise<void> {
  const now = input.now ?? new Date()
  const kv = getKv()
  const minuteKey = keys.rateWindow(
    `${input.workspaceId}:${input.channel}:min`,
    minuteBucket(now),
  )
  const dayKey = keys.rateWindow(`${input.workspaceId}:${input.channel}:day`, dayBucket(now))
  const groupKey = keys.rateWindow(`${input.listenerId}:group-dm`, dayBucket(now))

  const minute = await kv.incr(minuteKey)
  if (minute === 1) await kv.expire(minuteKey, 120)
  const day = await kv.incr(dayKey)
  if (day === 1) await kv.expire(dayKey, 60 * 60 * 36)
  const group = await kv.incr(groupKey)
  if (group === 1) await kv.expire(groupKey, 60 * 60 * 36)
}

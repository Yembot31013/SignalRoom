import type { TelegramPlan, WassenderPlan } from '@/lib/env'
import type { Channel } from '@/lib/schemas'

export type RateLimitPlan = {
  msgsPerMinute: number
  msgsPerDay: number
  dmMinGapMs: number
  groupDailyDmCap: number
}

/**
 * Wasender subscription names and session caps:
 * https://wasenderapi.com/help/account-billing/subscription-plans
 *
 * Paid plans advertise unlimited messages. Daily/minute numbers here are
 * WhatsApp-account pacing (ban risk), not a Wasender billing cap.
 */
export const WASSENDER_SESSION_CAP: Record<WassenderPlan, number> = {
  trial: 1,
  basic: 1,
  pro: 3,
  plus: 6,
  business: 10,
}

/** Conservative WhatsApp DM pacing shared by paid unlimited-message plans. */
const wassenderPaidPacing: RateLimitPlan = {
  msgsPerMinute: 10,
  msgsPerDay: 10_000,
  dmMinGapMs: 45_000,
  groupDailyDmCap: 20,
}

export const WASSENDER_PLAN_TABLE: Record<WassenderPlan, RateLimitPlan> = {
  trial: {
    msgsPerMinute: 4,
    msgsPerDay: 40,
    dmMinGapMs: 90_000,
    groupDailyDmCap: 6,
  },
  basic: wassenderPaidPacing,
  pro: wassenderPaidPacing,
  plus: wassenderPaidPacing,
  business: wassenderPaidPacing,
}

export const TELEGRAM_PLAN_TABLE: Record<TelegramPlan, RateLimitPlan> = {
  cautious: {
    msgsPerMinute: 6,
    msgsPerDay: 80,
    dmMinGapMs: 90_000,
    groupDailyDmCap: 8,
  },
  standard: {
    msgsPerMinute: 10,
    msgsPerDay: 200,
    dmMinGapMs: 45_000,
    groupDailyDmCap: 16,
  },
  aggressive: {
    msgsPerMinute: 16,
    msgsPerDay: 400,
    dmMinGapMs: 25_000,
    groupDailyDmCap: 28,
  },
}

export type RateLimitOverrides = {
  msgsPerMinute?: number
  msgsPerDay?: number
  dmMinGapMs?: number
  groupDailyDmCap?: number
}

export function applyRateLimitOverrides(
  base: RateLimitPlan,
  overrides: RateLimitOverrides,
): RateLimitPlan {
  return {
    msgsPerMinute: overrides.msgsPerMinute ?? base.msgsPerMinute,
    msgsPerDay: overrides.msgsPerDay ?? base.msgsPerDay,
    dmMinGapMs: overrides.dmMinGapMs ?? base.dmMinGapMs,
    groupDailyDmCap: overrides.groupDailyDmCap ?? base.groupDailyDmCap,
  }
}

export function resolveRateLimitPlan(
  channel: Channel,
  planId: WassenderPlan | TelegramPlan,
  overrides: RateLimitOverrides,
): RateLimitPlan {
  if (channel === 'whatsapp') {
    const plan = isWassenderPlan(planId) ? WASSENDER_PLAN_TABLE[planId] : WASSENDER_PLAN_TABLE.basic
    return applyRateLimitOverrides(plan, overrides)
  }
  const plan = isTelegramPlan(planId) ? TELEGRAM_PLAN_TABLE[planId] : TELEGRAM_PLAN_TABLE.cautious
  return applyRateLimitOverrides(plan, overrides)
}

function isWassenderPlan(value: string): value is WassenderPlan {
  return value in WASSENDER_PLAN_TABLE
}

function isTelegramPlan(value: string): value is TelegramPlan {
  return value in TELEGRAM_PLAN_TABLE
}

export function jitterDelay(minMs: number): number {
  const spread = Math.floor(minMs * 0.35)
  return minMs + Math.floor(Math.random() * (spread + 1))
}

export function nextAllowedAt(lastSentAtMs: number, minGapMs: number, now = Date.now()): number {
  return Math.max(now, lastSentAtMs + jitterDelay(minGapMs))
}

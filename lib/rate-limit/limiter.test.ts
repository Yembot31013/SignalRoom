import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { resetEnvCache } from '@/lib/env'
import { resetKvForTests } from '@/lib/kv'
import { evaluateSendLimit, planForChannel, recordSend } from '@/lib/rate-limit'

describe('rate limiter', () => {
  beforeEach(() => {
    process.env.APP_MODE = 'demo'
    process.env.WASSENDER_PLAN = 'basic'
    process.env.WASSENDER_MSGS_PER_MINUTE = '2'
    process.env.WASSENDER_GROUP_DAILY_DM_CAP = '1'
    resetEnvCache()
    resetKvForTests()
  })

  afterEach(() => {
    resetEnvCache()
    resetKvForTests()
  })

  it('uses env plan overrides', () => {
    const plan = planForChannel('whatsapp')
    expect(plan.msgsPerMinute).toBe(2)
    expect(plan.groupDailyDmCap).toBe(1)
  })

  it('defers after the per-minute cap instead of failing hard', async () => {
    const now = new Date('2026-10-06T10:00:10.000Z')
    await recordSend({
      workspaceId: 'ws_1',
      channel: 'whatsapp',
      listenerId: 'lsn_1',
      now,
    })
    await recordSend({
      workspaceId: 'ws_1',
      channel: 'whatsapp',
      listenerId: 'lsn_1',
      now,
    })
    const decision = await evaluateSendLimit({
      workspaceId: 'ws_1',
      channel: 'whatsapp',
      listenerId: 'lsn_1',
      now,
    })
    expect(decision.allowed).toBe(false)
    if (!decision.allowed) {
      expect(decision.reason).toBe('minute')
      expect(decision.retryAt).toBe('2026-10-06T10:01:00.000Z')
    }
  })

  it('defers when the group daily DM cap is hit', async () => {
    const now = new Date('2026-10-06T10:00:10.000Z')
    await recordSend({
      workspaceId: 'ws_1',
      channel: 'whatsapp',
      listenerId: 'lsn_1',
      now,
    })
    const later = new Date('2026-10-06T10:02:10.000Z')
    const decision = await evaluateSendLimit({
      workspaceId: 'ws_1',
      channel: 'whatsapp',
      listenerId: 'lsn_1',
      now: later,
    })
    expect(decision.allowed).toBe(false)
    if (!decision.allowed) {
      expect(decision.reason).toBe('group-cap')
    }
  })
})

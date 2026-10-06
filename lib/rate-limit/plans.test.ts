import { describe, expect, it } from 'vitest'
import { WASSENDER_PLAN_TABLE, WASSENDER_SESSION_CAP } from '@/lib/rate-limit/plans'

describe('Wasender plan table', () => {
  it('matches official session caps', () => {
    expect(WASSENDER_SESSION_CAP.basic).toBe(1)
    expect(WASSENDER_SESSION_CAP.pro).toBe(3)
    expect(WASSENDER_SESSION_CAP.plus).toBe(6)
    expect(WASSENDER_SESSION_CAP.business).toBe(10)
  })

  it('does not treat Basic as a tiny daily message quota', () => {
    expect(WASSENDER_PLAN_TABLE.basic.msgsPerDay).toBeGreaterThanOrEqual(10_000)
    expect(WASSENDER_PLAN_TABLE.trial.msgsPerDay).toBeLessThan(WASSENDER_PLAN_TABLE.basic.msgsPerDay)
  })
})

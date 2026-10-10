import { describe, expect, it } from 'vitest'
import {
  TELEGRAM_ARCHIVE_BUDGET_MESSAGES,
  filterMessagesNewerThan,
  resolveBackfillStopReason,
  shouldStopBackfillForBudget,
} from '@/lib/channels/telegram-archive-budget'

describe('telegram archive budget', () => {
  it('stops at the strategic message budget', () => {
    expect(shouldStopBackfillForBudget(TELEGRAM_ARCHIVE_BUDGET_MESSAGES - 1)).toBe(false)
    expect(shouldStopBackfillForBudget(TELEGRAM_ARCHIVE_BUDGET_MESSAGES)).toBe(true)
    expect(shouldStopBackfillForBudget(100, 100)).toBe(true)
  })

  it('filters only messages newer than the high-water mark', () => {
    const rows = [
      { id: 'a', telegramMsgId: 10 },
      { id: 'b', telegramMsgId: 11 },
      { id: 'c', telegramMsgId: 12 },
    ]
    expect(filterMessagesNewerThan(rows, 11).map((row) => row.id)).toEqual(['c'])
    expect(filterMessagesNewerThan(rows, undefined)).toHaveLength(3)
  })

  it('labels stop reasons honestly', () => {
    expect(
      resolveBackfillStopReason({
        done: true,
        messageCount: 500,
        hitEndOfHistory: true,
      }),
    ).toBe('end_of_history')
    expect(
      resolveBackfillStopReason({
        done: true,
        messageCount: TELEGRAM_ARCHIVE_BUDGET_MESSAGES,
        hitEndOfHistory: false,
      }),
    ).toBe('budget')
    expect(
      resolveBackfillStopReason({
        done: false,
        messageCount: 10,
        hitEndOfHistory: false,
      }),
    ).toBe('not_done')
  })
})

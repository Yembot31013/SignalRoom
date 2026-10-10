/**
 * Strategic Telegram archive budget — never walk mega-group history forever.
 * Aligned with searchable window (MAX_SEARCH_CHUNKS × CHUNK_SIZE ≈ 6_000).
 */
export const TELEGRAM_ARCHIVE_BUDGET_MESSAGES = 6_000

export type TelegramBackfillStopReason =
  | 'budget'
  | 'end_of_history'
  | 'forward_caught_up'
  | 'not_done'

export function shouldStopBackfillForBudget(
  messageCount: number,
  budget = TELEGRAM_ARCHIVE_BUDGET_MESSAGES,
): boolean {
  return messageCount >= budget
}

/** Keep only messages strictly newer than the archive high-water mark. */
export function filterMessagesNewerThan<T extends { telegramMsgId?: number }>(
  rows: T[],
  newestTelegramId: number | undefined,
): T[] {
  if (!newestTelegramId || newestTelegramId <= 0) return rows
  return rows.filter(
    (row) => typeof row.telegramMsgId === 'number' && row.telegramMsgId > newestTelegramId,
  )
}

export function resolveBackfillStopReason(input: {
  done: boolean
  messageCount: number
  hitEndOfHistory: boolean
  budget?: number
}): TelegramBackfillStopReason {
  if (!input.done) return 'not_done'
  if (input.hitEndOfHistory) return 'end_of_history'
  if (shouldStopBackfillForBudget(input.messageCount, input.budget)) return 'budget'
  return 'forward_caught_up'
}

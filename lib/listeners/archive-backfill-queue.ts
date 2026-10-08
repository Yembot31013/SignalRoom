import { getKv } from '@/lib/kv'
import { keys } from '@/lib/repos/keys'

/** Listeners with unfinished Telegram archive backfill — cron drains this. */
export async function enqueueArchiveBackfill(listenerId: string): Promise<void> {
  await getKv().sadd(keys.telegramArchiveBackfillQueue(), listenerId)
}

export async function dequeueArchiveBackfill(listenerId: string): Promise<void> {
  await getKv().srem(keys.telegramArchiveBackfillQueue(), listenerId)
}

export async function listArchiveBackfillQueue(): Promise<string[]> {
  return getKv().smembers(keys.telegramArchiveBackfillQueue())
}

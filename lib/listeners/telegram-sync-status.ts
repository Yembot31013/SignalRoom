import { getKv } from '@/lib/kv'
import { keys } from '@/lib/repos/keys'
import { nowIso } from '@/lib/schemas'

export type TelegramSyncState = 'idle' | 'running' | 'ok' | 'throttled' | 'error'

export type TelegramSyncStatus = {
  state: TelegramSyncState
  updatedAt: string
  participantsUpserted?: number
  messagesIngested?: number
  duplicatesSkipped?: number
  warning?: string
  /** True when Telegram/FLOOD or request volume tripped a safety stop. */
  redFlag?: boolean
}

const STATUS_TTL_SECONDS = 60 * 60 * 24
/** Long enough for one archive pass (pages + upserts); refreshed per page. */
export const TELEGRAM_SYNC_LOCK_TTL_SECONDS = 240

export async function getTelegramSyncStatus(
  listenerId: string,
): Promise<TelegramSyncStatus | null> {
  const raw = await getKv().get(keys.listenerTelegramSyncStatus(listenerId))
  if (!raw || typeof raw !== 'object') return null
  return raw as TelegramSyncStatus
}

/** True only while the NX sync lock is held (a pass is actually in-flight). */
export async function isTelegramSyncLockHeld(listenerId: string): Promise<boolean> {
  const locked = await getKv().get(keys.listenerTelegramSyncLock(listenerId))
  return Boolean(locked)
}

/**
 * UI/API status with stale-running recovery.
 * If KV says "running" but the NX lock is gone, the serverless pass already ended —
 * clear so Sync unlocks and cron can continue (does not wipe archive cursor).
 */
export async function resolveTelegramSyncStatus(
  listenerId: string,
): Promise<(TelegramSyncStatus & { activelyRunning: boolean }) | null> {
  const status = await getTelegramSyncStatus(listenerId)
  if (!status) return null

  const activelyRunning = await isTelegramSyncLockHeld(listenerId)

  if (status.state === 'running' && !activelyRunning) {
    const cleared = await setTelegramSyncStatus(listenerId, {
      state: 'ok',
      participantsUpserted: status.participantsUpserted,
      messagesIngested: status.messagesIngested,
      duplicatesSkipped: status.duplicatesSkipped,
      redFlag: status.redFlag === true,
      warning:
        status.warning ||
        'Previous sync pass finished. Cron or Sync archive will continue backfill from the last cursor.',
    })
    return { ...cleared, activelyRunning: false }
  }

  return { ...status, activelyRunning }
}

export async function setTelegramSyncStatus(
  listenerId: string,
  status: Omit<TelegramSyncStatus, 'updatedAt'> & { updatedAt?: string },
): Promise<TelegramSyncStatus> {
  const next: TelegramSyncStatus = {
    ...status,
    updatedAt: status.updatedAt ?? nowIso(),
  }
  await getKv().set(keys.listenerTelegramSyncStatus(listenerId), next, {
    ex: STATUS_TTL_SECONDS,
  })
  return next
}

/** Acquire a NX lock so by-slug + members + launch + cron never triple-sync. */
export async function acquireTelegramSyncLock(listenerId: string): Promise<boolean> {
  const ok = await getKv().set(keys.listenerTelegramSyncLock(listenerId), 1, {
    nx: true,
    ex: TELEGRAM_SYNC_LOCK_TTL_SECONDS,
  })
  return Boolean(ok)
}

/** Keep the lock alive across multi-page archive passes. */
export async function touchTelegramSyncLock(listenerId: string): Promise<void> {
  await getKv().expire(keys.listenerTelegramSyncLock(listenerId), TELEGRAM_SYNC_LOCK_TTL_SECONDS)
}

export async function releaseTelegramSyncLock(listenerId: string): Promise<void> {
  await getKv().del(keys.listenerTelegramSyncLock(listenerId))
}

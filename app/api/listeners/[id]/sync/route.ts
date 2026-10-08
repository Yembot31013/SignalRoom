import { after } from 'next/server'
import { requireUserId } from '@/lib/auth/session'
import { AppError, errorResponse, ok } from '@/lib/errors'
import { enqueueArchiveBackfill } from '@/lib/listeners/archive-backfill-queue'
import { syncListenerChannelRoster } from '@/lib/listeners/sync-channel-roster'
import {
  acquireTelegramSyncLock,
  releaseTelegramSyncLock,
  resolveTelegramSyncStatus,
  setTelegramSyncStatus,
} from '@/lib/listeners/telegram-sync-status'
import { requireListener } from '@/lib/repos'
import { requireCurrentWorkspace } from '@/lib/workspace/current'

type Params = { params: Promise<{ id: string }> }

/**
 * Manual Sync — RESUMES archive backfill from the stored cursor (never restarts).
 * Returns immediately; work continues via after() + cron even if the tab closes.
 */
export async function POST(_request: Request, { params }: Params): Promise<Response> {
  try {
    const userId = await requireUserId()
    const { id } = await params
    const workspace = await requireCurrentWorkspace(userId)
    const listener = await requireListener(id)
    if (listener.workspaceId !== workspace.id) {
      throw new AppError('forbidden', 'Listener is not in this workspace.')
    }
    if (listener.channel !== 'telegram') {
      throw new AppError('validation', 'Sync is only available for Telegram listeners.')
    }
    if (!listener.groupId || !listener.connectionId) {
      throw new AppError('validation', 'Connect Telegram and pick a group before syncing.')
    }

    // Clear stale "running" when the lock already expired.
    const existing = await resolveTelegramSyncStatus(listener.id)
    if (existing?.activelyRunning) {
      return ok({
        started: false,
        alreadyRunning: true,
        sync: {
          state: existing.state,
          updatedAt: existing.updatedAt,
          activelyRunning: true,
          warning: existing.warning ?? null,
          redFlag: existing.redFlag === true,
          messagesIngested: existing.messagesIngested ?? 0,
          participantsUpserted: existing.participantsUpserted ?? 0,
        },
      })
    }

    const locked = await acquireTelegramSyncLock(listener.id)
    if (!locked) {
      const sync = await resolveTelegramSyncStatus(listener.id)
      return ok({
        started: false,
        alreadyRunning: true,
        sync: sync
          ? {
              state: sync.state,
              updatedAt: sync.updatedAt,
              activelyRunning: sync.activelyRunning,
              warning: sync.warning ?? null,
              redFlag: sync.redFlag === true,
              messagesIngested: sync.messagesIngested ?? 0,
              participantsUpserted: sync.participantsUpserted ?? 0,
            }
          : null,
      })
    }

    await enqueueArchiveBackfill(listener.id)
    await setTelegramSyncStatus(listener.id, {
      state: 'running',
      warning: 'Syncing message archive (resuming from last cursor)…',
      redFlag: false,
    })

    after(async () => {
      try {
        await syncListenerChannelRoster(listener, {
          participantLimit: 80,
          alreadyLocked: true,
        })
      } catch {
        await releaseTelegramSyncLock(listener.id)
        await setTelegramSyncStatus(listener.id, {
          state: 'error',
          warning: 'Sync failed unexpectedly. Cron or Retry sync will continue from the last cursor.',
          redFlag: false,
        })
      }
    })

    return ok({
      started: true,
      alreadyRunning: false,
      sync: {
        state: 'running' as const,
        updatedAt: new Date().toISOString(),
        activelyRunning: true,
        warning: 'Syncing message archive (resuming from last cursor)…',
        redFlag: false,
        messagesIngested: existing?.messagesIngested ?? 0,
        participantsUpserted: existing?.participantsUpserted ?? 0,
      },
    })
  } catch (error) {
    return errorResponse(error)
  }
}

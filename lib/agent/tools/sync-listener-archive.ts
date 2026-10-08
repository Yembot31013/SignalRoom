import { z } from 'zod'
import { getMessageArchive } from '@/lib/channels/message-archive'
import { enqueueArchiveBackfill } from '@/lib/listeners/archive-backfill-queue'
import { syncListenerChannelRoster } from '@/lib/listeners/sync-channel-roster'
import { resolveTelegramSyncStatus } from '@/lib/listeners/telegram-sync-status'
import { getListener } from '@/lib/repos'
import { defineTool } from './types'
import type { AgentToolContext } from './context'

const inputSchema = z.object({
  reason: z.string().min(1),
})

/**
 * Let the agent kick / resume durable archive backfill (same path as Sync archive button).
 */
export function createSyncListenerArchiveTool(ctx: AgentToolContext) {
  return defineTool({
    name: 'syncListenerArchive',
    label: 'Sync archive',
    description:
      'Start or resume Telegram message-archive backfill for this listener (blob/JSONL). Resumes from the last cursor — never restarts from scratch. Also queues cron so work continues if the browser tab closes. Call when archiveMessageCount looks stale or backfill is incomplete.',
    inputSchema,
    outputSchema: z.object({
      started: z.boolean(),
      alreadyRunning: z.boolean(),
      archiveMessageCount: z.number(),
      groupMemberTotal: z.number().optional(),
      backfillDone: z.boolean(),
      redFlag: z.boolean(),
      note: z.string(),
    }),
    ui: {
      label: 'Syncing archive',
      summary: () => 'Sync archive',
    },
    execute: async ({ reason }) => {
      const listener = await getListener(ctx.listenerId)
      if (!listener || listener.id !== ctx.listenerId) {
        return {
          started: false,
          alreadyRunning: false,
          archiveMessageCount: 0,
          backfillDone: false,
          redFlag: false,
          note: `Listener missing (${reason}).`,
        }
      }
      if (listener.channel !== 'telegram') {
        return {
          started: false,
          alreadyRunning: false,
          archiveMessageCount: 0,
          backfillDone: false,
          redFlag: false,
          note: 'Archive sync is Telegram-only.',
        }
      }

      await resolveTelegramSyncStatus(listener.id)
      const before = await getMessageArchive(listener.id)
      await enqueueArchiveBackfill(listener.id)

      const result = await syncListenerChannelRoster(listener, {
        participantLimit: 60,
      })

      const archive = await getMessageArchive(listener.id)
      const count = archive?.messageCount ?? result.archiveMessageCount
      const done = archive?.backfill.done === true || result.backfillDone

      if (result.skipped) {
        return {
          started: false,
          alreadyRunning: true,
          archiveMessageCount: count,
          ...(archive?.groupMemberTotal !== undefined
            ? { groupMemberTotal: archive.groupMemberTotal }
            : {}),
          backfillDone: done,
          redFlag: false,
          note:
            `Sync already running or locked (${reason}). Archive currently has ${count.toLocaleString()} messages` +
            (before ? ` (was ${before.messageCount.toLocaleString()}).` : '.') +
            ' Cron continues even if the tab closes.',
        }
      }

      return {
        started: true,
        alreadyRunning: false,
        archiveMessageCount: count,
        ...(result.groupMemberTotal !== undefined
          ? { groupMemberTotal: result.groupMemberTotal }
          : {}),
        backfillDone: done,
        redFlag: result.redFlag,
        note: [
          `Archive sync pass for: ${reason}.`,
          `Stored ${count.toLocaleString()} messages` +
            (done ? ' (backfill complete).' : ' (more history queued for cron / next Sync).'),
          result.warning || '',
          'Find leads with searchGroupMessages — do not dump the full archive.',
        ]
          .filter(Boolean)
          .join(' '),
      }
    },
  })
}

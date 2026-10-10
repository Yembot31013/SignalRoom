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
      'Telegram only: start or resume pulling recent group history into the searchable archive. Resumes from the last cursor — never restarts from scratch. Continues in the background if the tab closes. Do NOT call on WhatsApp — ask for a .txt chat export + ingestChatExport instead.',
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
        const archive = await getMessageArchive(listener.id)
        return {
          started: false,
          alreadyRunning: false,
          archiveMessageCount: archive?.messageCount ?? 0,
          backfillDone: archive?.backfill.done === true,
          redFlag: false,
          note:
            'WhatsApp cannot pull full group history this way. Ask the operator to export the chat as .txt and attach it (paperclip), then use ingestChatExport.',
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
            `History sync already in progress (${reason}). Archive currently has ${count.toLocaleString()} messages` +
            (before ? ` (was ${before.messageCount.toLocaleString()}).` : '.') +
            ' It keeps going in the background.',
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
          `Pulled a history pass (${reason}).`,
          `Stored ${count.toLocaleString()} messages` +
            (done ? ' (recent window complete).' : ' (more recent history still coming in).'),
          result.warning || '',
          'Hunt with search / search wave — do not dump the full archive.',
        ]
          .filter(Boolean)
          .join(' '),
      }
    },
  })
}

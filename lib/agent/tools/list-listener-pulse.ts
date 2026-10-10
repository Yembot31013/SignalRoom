import { z } from 'zod'
import { getArchiveActivityStats } from '@/lib/channels/archive-activity'
import { getMessageArchive, listRecentArchiveMessages } from '@/lib/channels/message-archive'
import { resolveTelegramSyncStatus } from '@/lib/listeners/telegram-sync-status'
import { getListener, listArtifacts, listMembers } from '@/lib/repos'
import { defineTool } from './types'
import type { AgentToolContext } from './context'

const inputSchema = z.object({
  reason: z
    .string()
    .min(1)
    .describe('Why you are checking live roster/message state (e.g. kickoff, status check).'),
})

const outputSchema = z.object({
  /** Lean roster size (speakers + sample) — NOT always the full Telegram group size. */
  rosterCount: z.number(),
  groupMemberTotal: z.number().optional(),
  speakingCount: z.number(),
  /** Messages on roster member cards. */
  rosterMessagesTotal: z.number(),
  /** Messages in the searchable blob/JSONL archive. */
  archiveMessageCount: z.number(),
  archiveBackfillDone: z.boolean(),
  archiveSenderCount: z.number(),
  /** Incoming group messages today (Africa/Lagos calendar day). */
  messagesToday: z.number(),
  speakersToday: z.number(),
  /** Incoming group messages in the rolling last 7 calendar days. */
  messagesThisWeek: z.number(),
  speakersThisWeek: z.number(),
  activityTimeZone: z.string(),
  /** True only while a sync lock is held right now. */
  syncActivelyRunning: z.boolean(),
  syncState: z.string().nullable(),
  syncWarning: z.string().nullable(),
  excludedCount: z.number(),
  highIntentCount: z.number(),
  artifactCount: z.number(),
  recentSnippets: z.array(
    z.object({
      name: z.string(),
      handle: z.string(),
      snippet: z.string(),
      messagesCount: z.number(),
      status: z.string(),
    }),
  ),
  note: z.string(),
  /** @deprecated use rosterCount — kept so older prompts still parse. */
  memberCount: z.number(),
  /** @deprecated use rosterMessagesTotal + archiveMessageCount */
  messagesTotal: z.number(),
})

/** Live roster + message pulse so the agent can see empty vs active groups without guessing. */
export function createListListenerPulseTool(ctx: AgentToolContext) {
  return defineTool({
    name: 'listListenerPulse',
    label: 'Check listener pulse',
    description:
      'Fresh live pulse for THIS turn: lean roster vs full group size, archiveMessageCount, today/week incoming, and whether sync is actually running (lock) vs backfill still queued. Call before any member/message/sync claim. Never reuse an older pulse.',
    inputSchema,
    outputSchema,
    ui: {
      label: 'Checking listener pulse',
      summary: (input) => {
        const parsed = inputSchema.safeParse(input)
        return parsed.success ? `Pulse: ${parsed.data.reason}` : 'Checking listener pulse'
      },
    },
    execute: async ({ reason }) => {
      const listener = await getListener(ctx.listenerId)
      const [members, artifacts, archive, sync] = await Promise.all([
        listMembers(ctx.listenerId),
        listArtifacts(ctx.listenerId),
        getMessageArchive(ctx.listenerId),
        listener?.channel === 'telegram'
          ? resolveTelegramSyncStatus(ctx.listenerId)
          : Promise.resolve(null),
      ])
      const activity = await getArchiveActivityStats(ctx.listenerId, {
        rosterFallback: members.flatMap((member) =>
          (member.messages ?? [])
            .filter((row) => row.direction === 'received')
            .map((row) => ({
              senderId: member.channelUserId,
              sentAt: row.time,
              direction: row.direction,
            })),
        ),
      })
      const rosterMessagesTotal = members.reduce(
        (sum, member) => sum + (member.messagesCount ?? 0),
        0,
      )
      const archiveMessageCount = archive?.messageCount ?? 0
      const messagesTotal = Math.max(rosterMessagesTotal, archiveMessageCount)
      const speakingCount = members.filter((member) => (member.messagesCount ?? 0) > 0).length
      const excludedCount = members.filter((member) => member.status === 'excluded').length
      const highIntentCount = members.filter((member) => member.status === 'high-intent').length
      const syncActivelyRunning = sync?.activelyRunning === true
      const archiveBackfillDone = archive?.backfill.done === true

      let recentSnippets = [...members]
        .filter((member) => (member.lastSnippet || '').trim().length > 0)
        .sort((a, b) => (b.messagesCount ?? 0) - (a.messagesCount ?? 0))
        .slice(0, 6)
        .map((member) => ({
          name: member.name,
          handle: member.channelUserId,
          snippet: member.lastSnippet.slice(0, 160),
          messagesCount: member.messagesCount,
          status: member.status,
        }))

      if (recentSnippets.length === 0 && archive) {
        const recent = await listRecentArchiveMessages(archive, 6)
        recentSnippets = recent.map((row) => ({
          name: row.senderName,
          handle: row.senderId,
          snippet: row.text.slice(0, 160),
          messagesCount: 1,
          status: 'passive',
        }))
      }

      const groupMemberTotal = archive?.groupMemberTotal
      let note: string
      if (members.length === 0 && archiveMessageCount === 0) {
        note = `No roster or archive yet (${reason}). Telegram history backfill starts when the listener is opened.`
      } else {
        note = [
          `Pulse (${reason}):`,
          `${members.length} on lean roster` +
            (groupMemberTotal ? ` (group ≈ ${groupMemberTotal} members)` : '') +
            `; ${speakingCount} speaking.`,
          `${archiveMessageCount} messages in searchable archive` +
            (archiveBackfillDone
              ? ` (strategic window done${archive?.backfill.stopReason ? `: ${archive.backfill.stopReason}` : ''})`
              : ' (strategic backfill still queued)') +
            `; ${rosterMessagesTotal} mirrored on lean roster cards.`,
          `Incoming: ${activity.messagesToday} today / ${activity.messagesThisWeek} this week (${activity.timeZone}).`,
          syncActivelyRunning
            ? 'Sync pass is ACTIVELY running right now (lock held).'
            : archiveBackfillDone
              ? 'No sync pass in flight — Sync also runs a cheap forward catch-up for new TG messages.'
              : 'No sync pass in flight right now; cron/Sync continues the bounded backfill from the cursor (not full history).',
          'WA: history via .txt export + live webhooks. TG: recent strategic window + live keyword probe. Use searchGroupMessages — roster ≠ full group size.',
        ].join(' ')
      }

      return {
        rosterCount: members.length,
        ...(groupMemberTotal !== undefined ? { groupMemberTotal } : {}),
        speakingCount,
        rosterMessagesTotal,
        archiveMessageCount,
        archiveBackfillDone,
        archiveSenderCount: archive?.senderCount ?? speakingCount,
        messagesToday: activity.messagesToday,
        speakersToday: activity.speakersToday,
        messagesThisWeek: activity.messagesThisWeek,
        speakersThisWeek: activity.speakersThisWeek,
        activityTimeZone: activity.timeZone,
        syncActivelyRunning,
        syncState: sync?.state ?? null,
        syncWarning: sync?.warning ?? null,
        excludedCount,
        highIntentCount,
        artifactCount: artifacts.length,
        recentSnippets,
        note,
        memberCount: members.length,
        messagesTotal,
      }
    },
  })
}

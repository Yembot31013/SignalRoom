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
      'Fresh live pulse for THIS turn: lean roster vs full group size, archiveMessageCount, today/week incoming, and whether history sync is actively running. Call before any member/message/sync claim. Never reuse an older pulse. Narrate results in plain teammate language (no system jargon).',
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
      const channel = listener?.channel === 'telegram' ? 'telegram' : 'whatsapp'
      let note: string
      if (members.length === 0 && archiveMessageCount === 0) {
        note =
          channel === 'whatsapp'
            ? `No roster or searchable history yet (${reason}). WhatsApp cannot pull past group chat by itself — ask the operator to export the chat as .txt and attach it with the paperclip.`
            : `No roster or searchable history yet (${reason}). Telegram recent history starts pulling when the listener is opened.`
      } else {
        const historyStatus =
          channel === 'whatsapp'
            ? archiveMessageCount === 0
              ? 'No past messages loaded yet. Ask them to export the WhatsApp group chat as .txt and attach it (paperclip). New messages will show up as people chat going forward.'
              : `${archiveMessageCount} messages in searchable history (from chat export and/or live traffic); ${rosterMessagesTotal} mirrored on lean roster cards.`
            : `${archiveMessageCount} messages in searchable archive` +
              (archiveBackfillDone
                ? ` (recent window done${archive?.backfill.stopReason ? `: ${archive.backfill.stopReason}` : ''})`
                : ' (more recent history still coming in)') +
              `; ${rosterMessagesTotal} mirrored on lean roster cards.`

        const syncStatus =
          channel === 'whatsapp'
            ? ''
            : syncActivelyRunning
              ? 'History sync is actively running right now.'
              : archiveBackfillDone
                ? 'No sync pass in flight — a Sync pass can still catch new Telegram messages.'
                : 'No sync pass in flight right now; recent history will keep coming in in the background.'

        note = [
          `Pulse (${reason}):`,
          `${members.length} on lean roster` +
            (groupMemberTotal ? ` (group ≈ ${groupMemberTotal} members)` : '') +
            `; ${speakingCount} speaking.`,
          historyStatus,
          `Incoming: ${activity.messagesToday} today / ${activity.messagesThisWeek} this week (${activity.timeZone}).`,
          syncStatus,
          channel === 'whatsapp'
            ? 'WhatsApp past history needs a .txt chat export. Roster ≠ full group size.'
            : 'Telegram: recent history window + live keyword probe. Roster ≠ full group size.',
        ]
          .filter(Boolean)
          .join(' ')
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

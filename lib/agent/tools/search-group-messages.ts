import { z } from 'zod'
import { getMessageArchive, searchMessageArchive } from '@/lib/channels/message-archive'
import { isTelegramThrottleError } from '@/lib/channels/telegram-errors'
import { searchTelegramGroupMessages } from '@/lib/channels/telegram-message-search'
import { telegramClientFromSession } from '@/lib/channels/telegram-login'
import { getConnection, getListener, listMembers } from '@/lib/repos'
import {
  digitsOnly,
  expandQueryVariants,
  phonesMatch,
  textMatchesQuery,
} from '@/lib/search/query-match'
import { defineTool } from './types'
import type { AgentToolContext } from './context'

const inputSchema = z.object({
  query: z.string().min(2).describe('Keyword or short phrase to find in group messages.'),
  limit: z.number().int().min(1).max(25).optional(),
  source: z
    .enum(['archive', 'roster', 'live', 'all'])
    .optional()
    .describe(
      'archive = durable JSONL (preferred); roster = lean card cache; live = Telegram ephemeral keyword probe (does not store hits); all = archive → roster → live.',
    ),
  reason: z.string().min(1),
})

/**
 * Efficient message access — archive first, never dumps the full group into context.
 */
export function createSearchGroupMessagesTool(ctx: AgentToolContext) {
  return defineTool({
    name: 'searchGroupMessages',
    label: 'Search group messages',
    description:
      'Search this listener’s group messages by keyword. Prefers the durable archive (TG strategic window + WA export/live). live = ephemeral Telegram probe to confirm/check without storing. Returns a small hit list — never a full dump. Then ensureArchiveMember / evaluateMember on promising handles.',
    inputSchema,
    outputSchema: z.object({
      query: z.string(),
      totalHits: z.number(),
      archiveMessageCount: z.number().optional(),
      groupMemberTotal: z.number().optional(),
      hits: z.array(
        z.object({
          source: z.enum(['archive', 'roster', 'live']),
          memberId: z.string().optional(),
          handle: z.string(),
          name: z.string(),
          text: z.string(),
          time: z.string(),
          /** True when the sender handle itself is the phone/name query (not only mentioned in text). */
          senderMatch: z.boolean(),
        }),
      ),
      note: z.string(),
      redFlag: z.boolean().optional(),
    }),
    ui: {
      label: 'Searching messages',
      summary: (input) => {
        const parsed = inputSchema.safeParse(input)
        if (!parsed.success) return 'Searching messages'
        return `Search msgs: “${parsed.data.query.slice(0, 36)}”`
      },
    },
    execute: async ({ query, limit, source, reason }) => {
      const cap = limit ?? 12
      const mode = source ?? 'all'
      const hits: Array<{
        source: 'archive' | 'roster' | 'live'
        memberId?: string
        handle: string
        name: string
        text: string
        time: string
        senderMatch: boolean
      }> = []

      const archive = await getMessageArchive(ctx.listenerId)
      const roster = await listMembers(ctx.listenerId)
      const findRoster = (handle: string) =>
        roster.find(
          (member) =>
            member.channelUserId === handle || phonesMatch(member.channelUserId, handle),
        )
      const phoneNeedle = digitsOnly(query)
      const lookingForPhone = phoneNeedle.length >= 7
      const senderIsQuery = (handle: string, name: string) => {
        if (lookingForPhone) return phonesMatch(handle, phoneNeedle)
        return expandQueryVariants(query).some(
          (variant) =>
            textMatchesQuery(handle, variant) || textMatchesQuery(name, variant),
        )
      }

      if ((mode === 'archive' || mode === 'all') && archive) {
        const found = await searchMessageArchive(archive, query, { limit: Math.max(cap * 2, 20) })
        for (const row of found) {
          const member = findRoster(row.senderId)
          hits.push({
            source: 'archive',
            ...(member ? { memberId: member.id } : {}),
            handle: row.senderId,
            name: row.senderName,
            text: row.text.slice(0, 280),
            time: row.sentAt,
            senderMatch: senderIsQuery(row.senderId, row.senderName),
          })
        }
      }

      if ((mode === 'roster' || mode === 'all') && hits.length < cap) {
        const variants = expandQueryVariants(query)
        for (const member of roster) {
          const memberHay = `${member.name} ${member.channelUserId}`
          const memberMatch =
            variants.some((variant) => textMatchesQuery(memberHay, variant)) ||
            (lookingForPhone && phonesMatch(member.channelUserId, phoneNeedle))
          for (const row of member.messages) {
            if (
              !memberMatch &&
              !variants.some((variant) => textMatchesQuery(row.text, variant))
            ) {
              continue
            }
            hits.push({
              source: 'roster',
              memberId: member.id,
              handle: member.channelUserId,
              name: member.name,
              text: row.text.slice(0, 280) || member.lastSnippet.slice(0, 280),
              time: row.time,
              senderMatch: memberMatch,
            })
          }
          if (
            memberMatch &&
            member.messages.length === 0 &&
            !hits.some((hit) => hit.handle === member.channelUserId)
          ) {
            hits.push({
              source: 'roster',
              memberId: member.id,
              handle: member.channelUserId,
              name: member.name,
              text: member.lastSnippet.slice(0, 280) || '(on roster — no lean messages cached)',
              time: member.lastActiveAt ?? member.aiMindUpdatedAt ?? '',
              senderMatch: true,
            })
          }
        }
      }

      let redFlag = false
      let liveNote = ''
      if ((mode === 'live' || mode === 'all') && hits.length < cap) {
        const listener = await getListener(ctx.listenerId)
        if (listener?.channel === 'telegram' && listener.connectionId && listener.groupId) {
          const connection = await getConnection(listener.connectionId)
          if (connection?.sessionRef && connection.status === 'connected') {
            const client = await telegramClientFromSession(connection.sessionRef)
            try {
              const live = await searchTelegramGroupMessages(client, listener.groupId, query, {
                limit: cap - hits.length,
              })
              for (const row of live) {
                const member = findRoster(row.senderId)
                hits.push({
                  source: 'live',
                  ...(member ? { memberId: member.id } : {}),
                  handle: row.senderId,
                  name: row.senderName,
                  text: row.text,
                  time: row.sentAt,
                  senderMatch: senderIsQuery(row.senderId, row.senderName),
                })
              }
            } catch (error) {
              const message = error instanceof Error ? error.message : String(error)
              redFlag = isTelegramThrottleError(message)
              liveNote = redFlag
                ? ` Live Telegram search rate-limited.`
                : ` Live search failed: ${message.slice(0, 80)}.`
            } finally {
              try {
                await client.disconnect()
              } catch {
                // ignore
              }
            }
          }
        }
      }

      // Prefer messages FROM the queried phone/name over people who only mentioned it in text.
      const ranked = [...hits].sort((a, b) => Number(b.senderMatch) - Number(a.senderMatch))
      const capped = ranked.slice(0, cap)
      const senderHits = capped.filter((hit) => hit.senderMatch).length
      const archiveCount = archive?.messageCount ?? 0
      const groupTotal = archive?.groupMemberTotal
      return {
        query,
        totalHits: ranked.length,
        ...(archive ? { archiveMessageCount: archiveCount } : {}),
        ...(groupTotal !== undefined ? { groupMemberTotal: groupTotal } : {}),
        hits: capped,
        note: [
          `Keyword search for “${query}” (${reason}).`,
          lookingForPhone
            ? `${senderHits} hit(s) are FROM that number; others only mention it in text — prefer senderMatch=true.`
            : null,
          archive
            ? `Archive holds ${archiveCount} messages` +
              (groupTotal ? ` in a ~${groupTotal}-member group` : '') +
              (archive.backfill.done
                ? ` (strategic backfill done${archive.backfill.stopReason ? `: ${archive.backfill.stopReason}` : ''}).`
                : ' (strategic backfill still running).')
            : 'No searchable history yet — Telegram: recent history pulls in the background; WhatsApp: ask them to export the chat as .txt and attach it (paperclip).',
          'Roster shows speakers / samples only — not every silent member.',
          liveNote ||
            (mode === 'live' || capped.some((hit) => hit.source === 'live')
              ? ' Live hits are ephemeral (not written to archive) unless you later promote via ensureArchiveMember from durable rows.'
              : ''),
          'Next: ensureArchiveMember on the senderMatch handle → getMemberHistory / evaluateMember — never request a full dump.',
        ]
          .filter(Boolean)
          .join(' '),
        ...(redFlag ? { redFlag: true } : {}),
      }
    },
  })
}

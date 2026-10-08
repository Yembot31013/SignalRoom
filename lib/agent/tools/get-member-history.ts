import { z } from 'zod'
import {
  getMessageArchive,
  listArchiveMessagesBySender,
} from '@/lib/channels/message-archive'
import { getMember, getMemberByHandle, saveMember } from '@/lib/repos'
import { listWorkspaceSends } from '@/lib/repos/send-repo'
import { defineTool } from './types'
import type { AgentToolContext } from './context'

const inputSchema = z.object({
  memberId: z.string().optional(),
  handle: z.string().optional(),
  reason: z.string().min(1),
})

export function createGetMemberHistoryTool(ctx: AgentToolContext) {
  return defineTool({
    name: 'getMemberHistory',
    label: 'Member history',
    description:
      'Fetch one roster member’s stored group messages, mind fields, and profile. Pass memberId from searchMembers when possible.',
    inputSchema,
    outputSchema: z.object({
      found: z.boolean(),
      member: z
        .object({
          id: z.string(),
          name: z.string(),
          handle: z.string(),
          messagesCount: z.number(),
          status: z.string(),
          isAdmin: z.boolean().optional(),
          isBot: z.boolean().optional(),
          inMind: z.boolean(),
          needsMindReview: z.boolean(),
          aiMindThought: z.string(),
          proposedDraft: z.string().optional(),
          outreachDirection: z.string().optional(),
          inboxLeadId: z.string().optional(),
          alreadyContacted: z.boolean(),
          scheduledSendStatus: z.string().optional(),
          lastSnippet: z.string(),
          messages: z.array(
            z.object({
              text: z.string(),
              time: z.string(),
              direction: z.string(),
            }),
          ),
        })
        .optional(),
      note: z.string(),
    }),
    ui: {
      label: 'Loading member history',
      summary: (input) => {
        const parsed = inputSchema.safeParse(input)
        if (!parsed.success) return 'Loading history'
        return `History: ${parsed.data.handle || parsed.data.memberId || 'member'}`
      },
    },
    execute: async ({ memberId, handle, reason }) => {
      let member =
        (memberId ? await getMember(memberId) : null) ??
        (handle ? await getMemberByHandle(ctx.listenerId, handle) : null)
      if (!member || member.listenerId !== ctx.listenerId) {
        return {
          found: false,
          note: `Member not on lean roster (${reason}). Use ensureArchiveMember with the handle from searchGroupMessages.`,
        }
      }

      // Hydrate sparse roster cards from the searchable archive (bounded).
      if (member.messages.length < 4) {
        const archive = await getMessageArchive(ctx.listenerId)
        if (archive) {
          const rows = await listArchiveMessagesBySender(archive, member.channelUserId, {
            limit: 12,
          })
          if (rows.length > 0) {
            const known = new Set(member.messages.map((item) => item.id))
            const fresh = rows
              .filter((row) => !known.has(row.id))
              .map((row) => ({
                id: row.id,
                text: row.text.slice(0, 280),
                time: row.sentAt,
                direction: 'received' as const,
                isLeadSignal: false,
              }))
            if (fresh.length > 0) {
              member = await saveMember({
                ...member,
                messagesCount: Math.max(member.messagesCount, rows.length),
                lastSnippet: fresh[0]?.text ?? member.lastSnippet,
                messages: [...member.messages, ...fresh.reverse()].slice(-12),
              })
            }
          }
        }
      }

      const sends = await listWorkspaceSends(ctx.workspaceId)
      const relatedSend = sends.find(
        (send) =>
          send.listenerId === ctx.listenerId &&
          (send.memberId === member.id ||
            send.to === member.channelUserId ||
            send.to.endsWith(member.channelUserId)),
      )
      const alreadyContacted = Boolean(
        member.status === 'reached-out' ||
          member.aiMindCategory === 'already-reached' ||
          member.inboxLeadId ||
          relatedSend,
      )

      return {
        found: true,
        member: {
          id: member.id,
          name: member.name,
          handle: member.channelUserId,
          messagesCount: member.messagesCount,
          status: member.status,
          ...(member.isAdmin !== undefined ? { isAdmin: member.isAdmin } : {}),
          ...(member.isBot !== undefined ? { isBot: member.isBot } : {}),
          inMind: member.inMind === true,
          needsMindReview: member.needsMindReview === true,
          aiMindThought: member.aiMindThought,
          ...(member.proposedDraft ? { proposedDraft: member.proposedDraft } : {}),
          ...(member.outreachDirection ? { outreachDirection: member.outreachDirection } : {}),
          ...(member.inboxLeadId ? { inboxLeadId: member.inboxLeadId } : {}),
          alreadyContacted,
          ...(relatedSend ? { scheduledSendStatus: relatedSend.status } : {}),
          lastSnippet: member.lastSnippet,
          messages: member.messages.slice(-12).map((row) => ({
            text: row.text.slice(0, 280),
            time: row.time,
            direction: row.direction,
          })),
        },
        note: alreadyContacted
          ? `Already contacted / queued — skip outreach and find someone else (${reason}).`
          : `Loaded last ${Math.min(12, member.messages.length)} messages for: ${reason}. Use searchGroupMessages for more of the room.`,
      }
    },
  })
}

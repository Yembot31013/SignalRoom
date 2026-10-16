import { z } from 'zod'
import { hydrateMemberFromArchive } from '@/lib/channels/hydrate-member-archive'
import { getMember, getMemberByHandle } from '@/lib/repos'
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
      'Fetch one roster member’s group messages (hydrated from the searchable archive by their handle/id), mind fields, and profile. Pass memberId or handle — archive match is exact senderId with phone-match fallback. Pass memberId from searchMembers when possible.',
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

      // Always try archive hydrate by handle — lean roster alone is often 1–8 msgs.
      member = await hydrateMemberFromArchive(member, { minCached: 8, limit: 40 })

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

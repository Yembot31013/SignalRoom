import { z } from 'zod'
import { getMember, getMemberByHandle } from '@/lib/repos'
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
          inMind: z.boolean(),
          needsMindReview: z.boolean(),
          aiMindThought: z.string(),
          proposedDraft: z.string().optional(),
          outreachDirection: z.string().optional(),
          inboxLeadId: z.string().optional(),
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
      const member =
        (memberId ? await getMember(memberId) : null) ??
        (handle ? await getMemberByHandle(ctx.listenerId, handle) : null)
      if (!member || member.listenerId !== ctx.listenerId) {
        return { found: false, note: `Member not found (${reason}).` }
      }
      return {
        found: true,
        member: {
          id: member.id,
          name: member.name,
          handle: member.channelUserId,
          messagesCount: member.messagesCount,
          status: member.status,
          inMind: member.inMind === true,
          needsMindReview: member.needsMindReview === true,
          aiMindThought: member.aiMindThought,
          ...(member.proposedDraft ? { proposedDraft: member.proposedDraft } : {}),
          ...(member.outreachDirection ? { outreachDirection: member.outreachDirection } : {}),
          ...(member.inboxLeadId ? { inboxLeadId: member.inboxLeadId } : {}),
          lastSnippet: member.lastSnippet,
          messages: member.messages.slice(-30).map((row) => ({
            text: row.text,
            time: row.time,
            direction: row.direction,
          })),
        },
        note: `Loaded for: ${reason}`,
      }
    },
  })
}

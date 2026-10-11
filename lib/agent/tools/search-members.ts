import { z } from 'zod'
import { memberMatchesSearch } from '@/lib/agent/evaluate-member'
import { listMembers } from '@/lib/repos'
import { aiMindCategorySchema, memberStatusSchema } from '@/lib/schemas'
import { defineTool } from './types'
import type { AgentToolContext } from './context'

const inputSchema = z.object({
  query: z.string().optional().describe('Name, phone, or message text needle.'),
  status: memberStatusSchema.or(z.literal('all')).optional(),
  speaking: z.enum(['any', 'speaking', 'silent']).optional(),
  needsMindReview: z.boolean().optional(),
  inMind: z.boolean().optional(),
  category: aiMindCategorySchema.or(z.literal('all')).optional(),
  limit: z.number().int().min(1).max(40).optional(),
})

export function createSearchMembersTool(ctx: AgentToolContext) {
  return defineTool({
    name: 'searchMembers',
    label: 'Search roster',
    description:
      'Search/filter this listener’s roster by name, phone digits, or message text (fuzzy/partial — not exact-only). Prefer this when the operator asks for a person. Use before evaluate/addToMind. Does not change Mind.',
    inputSchema,
    outputSchema: z.object({
      totalMatched: z.number(),
      members: z.array(
        z.object({
          id: z.string(),
          name: z.string(),
          handle: z.string(),
          messagesCount: z.number(),
          status: z.string(),
          inMind: z.boolean(),
          needsMindReview: z.boolean(),
          lastSnippet: z.string(),
          isAdmin: z.boolean().optional(),
        }),
      ),
    }),
    ui: {
      label: 'Searching roster',
      summary: (input) => {
        const parsed = inputSchema.safeParse(input)
        if (!parsed.success) return 'Searching roster'
        const q = parsed.data.query?.trim()
        return q ? `Search: “${q.slice(0, 40)}”` : 'Filtered roster'
      },
    },
    execute: async (input) => {
      const limit = input.limit ?? 20
      const roster = await listMembers(ctx.listenerId)
      const matched = roster
        .filter((member) =>
          memberMatchesSearch(member, {
            query: input.query,
            status: input.status ?? 'all',
            speaking: input.speaking ?? 'any',
            needsMindReview: input.needsMindReview,
            inMind: input.inMind,
            category: input.category ?? 'all',
          }),
        )
        .sort((a, b) => (b.messagesCount ?? 0) - (a.messagesCount ?? 0))
      return {
        totalMatched: matched.length,
        members: matched.slice(0, limit).map((member) => ({
          id: member.id,
          name: member.name,
          handle: member.channelUserId,
          messagesCount: member.messagesCount,
          status: member.status,
          inMind: member.inMind === true,
          needsMindReview: member.needsMindReview === true,
          lastSnippet: member.lastSnippet,
          ...(member.isAdmin ? { isAdmin: true } : {}),
        })),
      }
    },
  })
}

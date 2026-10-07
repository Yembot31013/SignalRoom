import { z } from 'zod'
import { proposeFromMember } from '@/lib/leads/propose-from-member'
import { defineTool } from './types'
import type { AgentToolContext } from './context'

const inputSchema = z.object({
  memberId: z.string().min(1),
  draft: z.string().min(8).max(1200),
  outreachDirection: z.string().min(12).max(400),
  reason: z.string().min(1),
})

export function createProposeLeadTool(ctx: AgentToolContext) {
  return defineTool({
    name: 'proposeLead',
    label: 'Propose lead',
    description:
      'Create a pending inbox lead from a roster member with draft + outreach direction. Operator must approve before the first DM sends. Links member.inboxLeadId.',
    inputSchema,
    outputSchema: z.object({
      ok: z.boolean(),
      leadId: z.string().optional(),
      memberId: z.string(),
      note: z.string(),
    }),
    ui: {
      label: 'Proposing lead',
      summary: (input) => {
        const parsed = inputSchema.safeParse(input)
        return parsed.success ? `Propose ${parsed.data.memberId}` : 'Propose lead'
      },
    },
    execute: async ({ memberId, draft, outreachDirection, reason }) =>
      proposeFromMember({
        workspaceId: ctx.workspaceId,
        listenerId: ctx.listenerId,
        memberId,
        draft,
        outreachDirection,
        reason,
      }),
  })
}

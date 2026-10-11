import { z } from 'zod'
import { resolveContact } from '@/lib/leads/resolve-contact'
import { defineTool } from './types'
import type { AgentToolContext } from './context'

const inputSchema = z.object({
  phoneOrText: z
    .string()
    .min(5)
    .max(2000)
    .describe('Phone number, WhatsApp handle, or free text that contains a shared contact/number.'),
  preferredHandle: z.string().min(5).max(32).optional(),
  reason: z.string().min(1).describe('Why you are checking this contact (dedupe before outreach/referral).'),
})

const sendSchema = z.object({
  sendId: z.string(),
  status: z.string(),
  purpose: z.string(),
  notBefore: z.string(),
  bodyPreview: z.string(),
})

const outputSchema = z.object({
  handle: z.string(),
  status: z.enum(['unknown', 'existing_lead', 'scheduled', 'already_sent', 'on_roster']),
  leadId: z.string().optional(),
  leadName: z.string().optional(),
  leadApproval: z.string().optional(),
  threadLabel: z.string().optional(),
  inboxStatus: z.string().optional(),
  flaggedAsHot: z.boolean().optional(),
  rosterMemberId: z.string().optional(),
  rosterName: z.string().optional(),
  rosterStatus: z.string().optional(),
  rosterMessagesCount: z.number().optional(),
  systemDmInitiated: z.boolean(),
  pendingSends: z.array(sendSchema),
  sentSends: z.array(sendSchema),
  note: z.string(),
})

export function createResolveContactTool(ctx: AgentToolContext) {
  return defineTool({
    name: 'resolveContact',
    label: 'Resolve contact',
    description:
      'Check a phone/handle against inbox leads, outbound schedule, AND this listener’s roster. status=on_roster means they are in the group roster but not an inbox lead yet — never say “unknown to the system” in that case. Call before claiming someone is new or already contacted.',
    inputSchema,
    outputSchema,
    ui: {
      label: 'Resolving contact',
      summary: (input) => {
        const parsed = inputSchema.safeParse(input)
        return parsed.success ? `Resolve contact: ${parsed.data.reason}` : 'Resolve contact'
      },
    },
    execute: async ({ phoneOrText, preferredHandle, reason }) => {
      const result = await resolveContact({
        workspaceId: ctx.workspaceId,
        listenerId: ctx.listenerId,
        phoneOrText,
        preferredHandle,
      })
      return {
        ...result,
        note: `${result.note} (${reason})`,
      }
    },
  })
}

import { z } from 'zod'
import { openReferralLead } from '@/lib/leads/open-referral-lead'
import { defineTool } from './types'
import type { AgentToolContext } from './context'

const inputSchema = z.object({
  referrerLeadId: z
    .string()
    .min(1)
    .describe('Lead id of the person who shared the contact (badge + thank-you context land there).'),
  phoneOrText: z
    .string()
    .min(5)
    .max(2000)
    .describe('Shared phone number, WhatsApp contact, or text containing the number.'),
  contactName: z.string().min(1).max(120).optional(),
  draft: z
    .string()
    .min(8)
    .max(1200)
    .describe('First-DM draft for the referred contact (natural chat, not email).'),
  outreachDirection: z
    .string()
    .min(8)
    .max(400)
    .describe('Angle for the referral thread: who, why this contact, what to ask.'),
  reason: z.string().min(1).describe('Why this referral is worth opening.'),
})

const outputSchema = z.object({
  ok: z.boolean(),
  created: z.boolean(),
  leadId: z.string().optional(),
  handle: z.string().optional(),
  status: z.string().optional(),
  note: z.string(),
})

export function createOpenReferralLeadTool(ctx: AgentToolContext) {
  return defineTool({
    name: 'openReferralLead',
    label: 'Open referral lead',
    description:
      'Open a pending inbox thread from a shared contact/number. Dedupes against existing leads and the outbound schedule. Leaves a clickable system badge on the referrer thread. Operator must still approve before the first DM sends. Prefer resolveContact first when unsure.',
    inputSchema,
    outputSchema,
    ui: {
      label: 'Opening referral thread',
    summary: (input) => {
      const parsed = inputSchema.safeParse(input)
      if (!parsed.success) return 'Open referral lead'
      const label =
        parsed.data.contactName?.trim() ||
        parsed.data.phoneOrText.trim().slice(0, 40)
      return `Referral: ${label}`
    },
    },
    execute: async (args) =>
      openReferralLead({
        workspaceId: ctx.workspaceId,
        listenerId: ctx.listenerId,
        referrerLeadId: args.referrerLeadId,
        phoneOrText: args.phoneOrText,
        contactName: args.contactName,
        draft: args.draft,
        outreachDirection: args.outreachDirection,
        reason: args.reason,
      }),
  })
}

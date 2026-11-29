import { z } from 'zod'
import { setLeadOutreachState } from '@/lib/leads/set-outreach-state'
import { getLead, getListener } from '@/lib/repos'
import { defineTool } from './types'
import type { AgentToolContext } from './context'

const inputSchema = z.object({
  leadId: z.string().min(1),
  action: z.enum(['pause', 'resume', 'mark_closed', 'mark_wrong_number']),
  reason: z.string().max(240).optional(),
})

const outputSchema = z.object({
  ok: z.boolean(),
  action: z.enum(['pause', 'resume', 'mark_closed', 'mark_wrong_number']),
  leadId: z.string().optional(),
  name: z.string().optional(),
  threadLabel: z.string().optional(),
  outreachPaused: z.boolean().optional(),
  cancelledSends: z.number(),
  note: z.string(),
})

/**
 * Hard stop/resume for a 1:1 thread.
 * Does not close WhatsApp/Telegram — stops our drafting/sending.
 */
export function createSetThreadOutreachTool(ctx: AgentToolContext) {
  return defineTool({
    name: 'setThreadOutreach',
    label: 'Set thread outreach',
    description:
      'Pause, resume, or hard-close outreach on one inbox thread from this listener. Use mark_closed for not interested, mark_wrong_number for wrong number, pause to freeze without labeling, resume to continue. Cancels queued sends. Does NOT close WhatsApp/Telegram itself.',
    inputSchema,
    outputSchema,
    ui: {
      label: 'Updating outreach state',
      summary: (input) => {
        const parsed = inputSchema.safeParse(input)
        if (!parsed.success) return 'Updated outreach state'
        return `Outreach ${parsed.data.action.replaceAll('_', ' ')}`
      },
    },
    execute: async ({ leadId, action, reason }) => {
      const listener = await getListener(ctx.listenerId)
      if (!listener) {
        return {
          ok: false,
          action,
          cancelledSends: 0,
          note: 'Listener not found.',
        }
      }
      const lead = await getLead(leadId)
      if (!lead || lead.workspaceId !== ctx.workspaceId || lead.listenerId !== ctx.listenerId) {
        return {
          ok: false,
          action,
          cancelledSends: 0,
          note: 'Lead not found on this listener.',
        }
      }
      const result = await setLeadOutreachState({
        leadId,
        workspaceId: ctx.workspaceId,
        action,
        reason,
      })
      return {
        ok: result.ok,
        action: result.action,
        ...(result.lead
          ? {
              leadId: result.lead.id,
              name: result.lead.name,
              threadLabel: result.lead.threadLabel,
              outreachPaused: Boolean(result.lead.outreachPaused),
            }
          : {}),
        cancelledSends: result.cancelledSends,
        note: result.note,
      }
    },
  })
}

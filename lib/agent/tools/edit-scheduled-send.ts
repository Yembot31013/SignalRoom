import { z } from 'zod'
import { lintOutreachDraft } from '@/lib/agent/safety-lint'
import { updateScheduledSend } from '@/lib/schedule/edit-send'
import { defineTool } from './types'
import type { AgentToolContext } from './context'

const inputSchema = z.object({
  sendId: z.string().min(1).describe('ScheduledSend id from listScheduledSends.'),
  body: z
    .string()
    .min(8)
    .max(2000)
    .optional()
    .describe('New outbound message body. Omit to keep the current body.'),
  notBefore: z
    .string()
    .optional()
    .describe('Absolute ISO time to send. Prefer urgency when possible.'),
  urgency: z
    .enum(['immediate', 'high', 'normal', 'low'])
    .optional()
    .describe(
      'Bias inside the local WhatsApp window: immediate/high = soon, normal = mid, low = late. Ignored when notBefore is set.',
    ),
  reason: z.string().min(1).describe('Why you are changing this scheduled send.'),
})

const outputSchema = z.object({
  ok: z.boolean(),
  sendId: z.string(),
  status: z.string().optional(),
  notBefore: z.string().optional(),
  bodyPreview: z.string().optional(),
  note: z.string(),
})

/**
 * Edit a queued outbound DM (body and/or send time) for this listener.
 */
export function createEditScheduledSendTool(ctx: AgentToolContext) {
  return defineTool({
    name: 'editScheduledSend',
    label: 'Edit scheduled send',
    description:
      'Change the body and/or send time of a queued outbound 1:1 (ScheduledSend) on this listener. Use after listScheduledSends when the operator asks to rewrite, delay, or hurry a DM that has not sent yet. Does not send immediately — use urgency=immediate or notBefore=now only when they want it soon inside the window. Cannot edit sent/blocked rows.',
    inputSchema,
    outputSchema,
    ui: {
      label: 'Editing scheduled send',
      summary: (input) => {
        const parsed = inputSchema.safeParse(input)
        return parsed.success
          ? `Edit schedule: ${parsed.data.reason}`
          : 'Editing scheduled send'
      },
    },
    execute: async ({ sendId, body, notBefore, urgency, reason }) => {
      if (body === undefined && notBefore === undefined && urgency === undefined) {
        return {
          ok: false,
          sendId,
          note: 'Provide body, notBefore, and/or urgency to change the scheduled send.',
        }
      }
      if (body !== undefined) {
        const lint = lintOutreachDraft(body, 'direct', { maxLength: 450 })
        if (!lint.ok) {
          return {
            ok: false,
            sendId,
            note: `Draft blocked: ${lint.flags.map((f) => f.reason).join('; ')}`,
          }
        }
      }
      const result = await updateScheduledSend({
        workspaceId: ctx.workspaceId,
        listenerId: ctx.listenerId,
        sendId,
        ...(body !== undefined ? { body } : {}),
        ...(notBefore !== undefined ? { notBefore } : {}),
        ...(urgency !== undefined && notBefore === undefined ? { urgency } : {}),
        reason,
      })
      return {
        ok: result.ok,
        sendId,
        ...(result.send
          ? {
              status: result.send.status,
              notBefore: result.send.notBefore,
              bodyPreview: result.send.body.slice(0, 160),
            }
          : {}),
        note: result.note,
      }
    },
  })
}

import { z } from 'zod'
import { getScheduledSend } from '@/lib/repos/send-repo'
import { cancelScheduledSend } from '@/lib/schedule/cancel-send'
import { defineTool } from './types'
import type { AgentToolContext } from './context'

const inputSchema = z.object({
  sendId: z.string().min(1).describe('ScheduledSend id from listScheduledSends.'),
  reason: z.string().min(1).describe('Why you are cancelling this outbound send.'),
})

const outputSchema = z.object({
  ok: z.boolean(),
  sendId: z.string(),
  status: z.string().optional(),
  note: z.string(),
})

/**
 * Cancel a queued outbound DM for this listener before it goes out.
 */
export function createCancelScheduledSendTool(ctx: AgentToolContext) {
  return defineTool({
    name: 'cancelScheduledSend',
    label: 'Cancel scheduled send',
    description:
      'Stop a queued outbound 1:1 (ScheduledSend) on this listener so it will not send. Use after listScheduledSends when the operator says cancel / don’t send / pull it. Already-sent rows cannot be cancelled.',
    inputSchema,
    outputSchema,
    ui: {
      label: 'Cancelling scheduled send',
      summary: (input) => {
        const parsed = inputSchema.safeParse(input)
        return parsed.success
          ? `Cancel schedule: ${parsed.data.reason}`
          : 'Cancelling scheduled send'
      },
    },
    execute: async ({ sendId, reason }) => {
      const row = await getScheduledSend(sendId)
      if (!row || row.workspaceId !== ctx.workspaceId) {
        return { ok: false, sendId, note: 'Send not found in this workspace.' }
      }
      if (row.listenerId !== ctx.listenerId) {
        return { ok: false, sendId, note: 'Send is not on this listener.' }
      }
      const result = await cancelScheduledSend(
        ctx.workspaceId,
        sendId,
        `Listener agent: ${reason}`.slice(0, 240),
      )
      return {
        ok: result.ok,
        sendId: result.sendId,
        ...(result.status ? { status: result.status } : {}),
        note: result.note,
      }
    },
  })
}

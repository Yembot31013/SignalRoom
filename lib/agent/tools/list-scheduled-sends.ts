import { z } from 'zod'
import { getLead } from '@/lib/repos'
import { listWorkspaceSends } from '@/lib/repos/send-repo'
import { defineTool } from './types'
import type { AgentToolContext } from './context'

const inputSchema = z.object({
  status: z
    .enum(['queued', 'sending', 'deferred', 'sent', 'blocked', 'failed', 'pending', 'all'])
    .optional()
    .describe(
      'Filter. pending = queued|sending|deferred (waiting to go out). Default pending when asking about the schedule.',
    ),
  limit: z.number().int().min(1).max(40).optional(),
  reason: z.string().min(1).describe('Why you are checking the outbound schedule.'),
})

const sendRowSchema = z.object({
  sendId: z.string(),
  leadId: z.string().optional(),
  leadName: z.string().optional(),
  purpose: z.string(),
  channel: z.string(),
  to: z.string(),
  status: z.string(),
  notBefore: z.string(),
  bodyPreview: z.string(),
  reason: z.string().optional(),
  workflowRunId: z.string().optional(),
})

const outputSchema = z.object({
  total: z.number(),
  pendingCount: z.number(),
  sends: z.array(sendRowSchema),
  note: z.string(),
})

const PENDING = new Set(['queued', 'sending', 'deferred'])

/**
 * Outbound ScheduledSend queue for this listener (not group-chat content).
 * Use when the operator asks what is on schedule / queued / waiting to send.
 */
export function createListScheduledSendsTool(ctx: AgentToolContext) {
  return defineTool({
    name: 'listScheduledSends',
    label: 'Outbound schedule',
    description:
      'List outbound 1:1 messages queued for this listener (ScheduledSend): pending first DMs and follow-ups waiting for the local send window, plus recently sent/failed/blocked. This is NOT group chat. Call when the operator asks about messages on schedule, queued sends, when DMs go out, or cron/workflow delivery status.',
    inputSchema,
    outputSchema,
    ui: {
      label: 'Checking outbound schedule',
      summary: (input) => {
        const parsed = inputSchema.safeParse(input)
        return parsed.success
          ? `Outbound schedule: ${parsed.data.reason}`
          : 'Checking outbound schedule'
      },
    },
    execute: async ({ status, limit, reason }) => {
      const filter = status ?? 'pending'
      const all = (await listWorkspaceSends(ctx.workspaceId)).filter(
        (row) => row.listenerId === ctx.listenerId,
      )
      const pendingCount = all.filter((row) => PENDING.has(row.status)).length
      const filtered =
        filter === 'all'
          ? all
          : filter === 'pending'
            ? all.filter((row) => PENDING.has(row.status))
            : all.filter((row) => row.status === filter)

      const slice = filtered.slice(0, limit ?? 20)
      const sends = await Promise.all(
        slice.map(async (row) => {
          const lead = row.leadId ? await getLead(row.leadId) : null
          return {
            sendId: row.id,
            ...(row.leadId ? { leadId: row.leadId } : {}),
            ...(lead?.name ? { leadName: lead.name } : {}),
            purpose: row.purpose,
            channel: row.channel,
            to: row.to,
            status: row.status,
            notBefore: row.notBefore,
            bodyPreview: row.body.slice(0, 160),
            ...(row.reason ? { reason: row.reason } : {}),
            ...(row.workflowRunId ? { workflowRunId: row.workflowRunId } : {}),
          }
        }),
      )

      const note =
        pendingCount === 0
          ? `No pending outbound for this listener (${reason}). Inbox "Sent" can still list approved threads that are waiting on the window — check autoReply / notBefore on those leads.`
          : `${pendingCount} pending outbound send(s) waiting on the local window or in-flight (${reason}).`

      return {
        total: filtered.length,
        pendingCount,
        sends,
        note,
      }
    },
  })
}

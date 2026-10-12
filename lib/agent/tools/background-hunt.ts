import { z } from 'zod'
import {
  cancelBackgroundHunt,
  getBackgroundHuntStatus,
  startBackgroundHunt,
} from '@/lib/hunt/background-hunt'
import { defineTool } from './types'
import type { AgentToolContext } from './context'

const startSchema = z.object({
  reason: z.string().min(1).max(280),
  extraQueries: z.array(z.string().min(2).max(80)).max(3).optional(),
  replace: z
    .boolean()
    .optional()
    .describe('Cancel any active hunt and start fresh. Default true.'),
})

export function createStartBackgroundHuntTool(ctx: AgentToolContext) {
  return defineTool({
    name: 'startBackgroundHunt',
    label: 'Start background hunt',
    description:
      'Queue a durable background hunt: keyword/regex wave over the archive, then evaluate candidates in cron ticks and auto-add should-reach people to Mind. Prefer this when the operator wants to hunt a lot / fill Mind — do not evaluate dozens in one chat turn.',
    inputSchema: startSchema,
    outputSchema: z.object({
      ok: z.boolean(),
      jobId: z.string().optional(),
      status: z.string().optional(),
      candidateCount: z.number().optional(),
      angles: z.array(z.object({ label: z.string(), query: z.string() })).optional(),
      replacedJobId: z.string().optional(),
      note: z.string(),
    }),
    ui: {
      label: 'Starting background hunt',
      summary: (input) => {
        const parsed = startSchema.safeParse(input)
        return parsed.success
          ? `Hunt: ${parsed.data.reason.slice(0, 40)}`
          : 'Background hunt'
      },
    },
    execute: async (input) => {
      const result = await startBackgroundHunt({
        workspaceId: ctx.workspaceId,
        listenerId: ctx.listenerId,
        reason: input.reason,
        extraQueries: input.extraQueries,
        replace: input.replace !== false,
      })
      if (!result.ok) {
        return {
          ok: false,
          jobId: result.jobId,
          status: result.status,
          note: result.note,
        }
      }
      return {
        ok: true,
        jobId: result.jobId,
        status: result.status,
        candidateCount: result.candidateCount,
        angles: result.angles,
        replacedJobId: result.replacedJobId,
        note: result.note,
      }
    },
  })
}

export function createGetHuntStatusTool(ctx: AgentToolContext) {
  return defineTool({
    name: 'getHuntStatus',
    label: 'Hunt status',
    description:
      'Check progress of the listener’s background hunt (scanned / evaluated / added to Mind / remaining).',
    inputSchema: z.object({}),
    outputSchema: z.object({
      found: z.boolean(),
      jobId: z.string().optional(),
      status: z.string().optional(),
      scanned: z.number().optional(),
      evaluated: z.number().optional(),
      addedToMind: z.number().optional(),
      skipped: z.number().optional(),
      remaining: z.number().optional(),
      candidateCount: z.number().optional(),
      note: z.string(),
    }),
    ui: {
      label: 'Checking hunt status',
      summary: () => 'Hunt status',
    },
    execute: async () => {
      const result = await getBackgroundHuntStatus(ctx.listenerId)
      if (!result.found || !result.job) {
        return { found: false, note: result.note }
      }
      const job = result.job
      return {
        found: true,
        jobId: job.id,
        status: job.status,
        scanned: job.stats.scanned,
        evaluated: job.stats.evaluated,
        addedToMind: job.stats.addedToMind,
        skipped: job.stats.skipped,
        remaining: Math.max(0, job.candidates.length - job.cursor),
        candidateCount: job.candidates.length,
        note: result.note,
      }
    },
  })
}

export function createCancelHuntTool(ctx: AgentToolContext) {
  return defineTool({
    name: 'cancelHunt',
    label: 'Cancel hunt',
    description: 'Cancel the active background hunt for this listener.',
    inputSchema: z.object({
      reason: z.string().min(1).max(200).optional(),
    }),
    outputSchema: z.object({
      ok: z.boolean(),
      jobId: z.string().optional(),
      note: z.string(),
    }),
    ui: {
      label: 'Cancelling hunt',
      summary: () => 'Cancel hunt',
    },
    execute: async () => cancelBackgroundHunt(ctx.listenerId),
  })
}

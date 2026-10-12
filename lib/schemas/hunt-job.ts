import { z } from 'zod'
import { isoDateSchema } from './common'

export const huntJobStatusSchema = z.enum([
  'queued',
  'running',
  'done',
  'failed',
  'cancelled',
])

export const huntCandidateSchema = z.object({
  handle: z.string().min(1),
  name: z.string(),
  memberId: z.string().optional(),
  sampleQuote: z.string().optional(),
  angles: z.array(z.string()).default([]),
})

export const huntJobStatsSchema = z.object({
  scanned: z.number().int().nonnegative(),
  evaluated: z.number().int().nonnegative(),
  addedToMind: z.number().int().nonnegative(),
  skipped: z.number().int().nonnegative(),
})

export const huntJobSchema = z.object({
  id: z.string().min(1),
  workspaceId: z.string().min(1),
  listenerId: z.string().min(1),
  status: huntJobStatusSchema,
  reason: z.string().min(1).max(280),
  angles: z.array(
    z.object({
      label: z.string(),
      query: z.string(),
    }),
  ),
  candidates: z.array(huntCandidateSchema),
  cursor: z.number().int().nonnegative(),
  stats: huntJobStatsSchema,
  createdAt: isoDateSchema,
  updatedAt: isoDateSchema,
  error: z.string().max(400).optional(),
})

export type HuntJob = z.infer<typeof huntJobSchema>
export type HuntJobStatus = z.infer<typeof huntJobStatusSchema>
export type HuntCandidate = z.infer<typeof huntCandidateSchema>
export type HuntJobStats = z.infer<typeof huntJobStatsSchema>

export const HUNT_MAX_CANDIDATES = 80
export const HUNT_EVALS_PER_TICK = 5
export const HUNT_MAX_JOBS_PER_TICK = 3

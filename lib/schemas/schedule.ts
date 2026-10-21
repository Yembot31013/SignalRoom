import { z } from 'zod'
import { isoDateSchema } from './common'

/** Local weekday: 0 = Sunday … 6 = Saturday (JS Date.getDay). */
export const sendWindowSchema = z.object({
  id: z.string().min(1),
  label: z.string().min(1),
  timeZone: z.string().min(1),
  days: z.array(z.number().int().min(0).max(6)).min(1),
  startHour: z.number().int().min(0).max(23),
  endHour: z.number().int().min(1).max(24),
})

export const workspaceScheduleSchema = z.object({
  workspaceId: z.string().min(1),
  windows: z.array(sendWindowSchema),
  /** Minutes to stagger bulk sends within a window. */
  staggerMinutes: z.number().int().min(0).max(120).default(8),
  /** Days of silence after last outbound before queuing a follow-up. */
  quietFollowUpDays: z.number().int().min(1).max(21).default(5),
  /** Cap on automatic quiet follow-ups per lead (after the first DM). */
  maxFollowUps: z.number().int().min(0).max(5).default(2),
  /** Days after a read receipt before an engaged-stall nudge. */
  engagedNudgeDaysAfterRead: z.number().int().min(1).max(14).default(1),
  /** Days after our last message with no read receipt before the same nudge. */
  engagedNudgeDaysIfUnread: z.number().int().min(1).max(21).default(3),
  /** Cap on post-reply nudges once they have already replied and then gone quiet. */
  maxEngagedNudges: z.number().int().min(0).max(4).default(2),
  updatedAt: isoDateSchema,
})

export type SendWindow = z.infer<typeof sendWindowSchema>
export type WorkspaceSchedule = z.infer<typeof workspaceScheduleSchema>

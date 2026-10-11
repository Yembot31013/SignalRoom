import { z } from 'zod'
import { isoDateSchema } from './common'

export const sendKindSchema = z.enum(['direct', 'group'])
export const sendStatusSchema = z.enum(['queued', 'sending', 'sent', 'deferred', 'blocked', 'failed'])

export const sendPurposeSchema = z.enum(['first-dm', 'follow-up', 'manual'])

export const scheduledSendSchema = z.object({
  id: z.string().min(1),
  workspaceId: z.string().min(1),
  listenerId: z.string().min(1),
  leadId: z.string().min(1).optional(),
  memberId: z.string().min(1).optional(),
  channel: z.enum(['whatsapp', 'telegram']),
  kind: sendKindSchema,
  purpose: sendPurposeSchema.default('first-dm'),
  to: z.string().min(1),
  body: z.string().min(1),
  status: sendStatusSchema,
  notBefore: isoDateSchema,
  reason: z.string().optional(),
  /** Vercel Workflow run id when driven by outreachLeadWorkflow. */
  workflowRunId: z.string().optional(),
  createdAt: isoDateSchema,
  /** Last status transition (sending / sent / failed). Used for stuck-send recovery. */
  updatedAt: isoDateSchema.optional(),
  /** When channel accepted the DM (status became sent). */
  sentAt: isoDateSchema.optional(),
})

export const conversationSchema = z.object({
  id: z.string().min(1),
  workspaceId: z.string().min(1),
  listenerId: z.string().min(1),
  activeStreamId: z.string().min(1).nullable(),
  messages: z.array(z.unknown()),
  updatedAt: isoDateSchema,
})

export type ScheduledSend = z.infer<typeof scheduledSendSchema>
export type Conversation = z.infer<typeof conversationSchema>

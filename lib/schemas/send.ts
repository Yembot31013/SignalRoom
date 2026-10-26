import { z } from 'zod'
import { isoDateSchema } from './common'

export const sendKindSchema = z.enum(['direct', 'group'])
export const sendStatusSchema = z.enum(['queued', 'sending', 'sent', 'deferred', 'blocked', 'failed'])

export const sendPurposeSchema = z.enum(['first-dm', 'follow-up', 'manual', 'nudge'])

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
  /** Caption / text. Empty allowed when mediaUrl is set (captionless video like WhatsApp). */
  body: z.string(),
  /** Optional media attached to this outbound (pitch video, etc.). */
  mediaKind: z.enum(['video', 'image', 'audio', 'document']).optional(),
  mediaUrl: z.string().min(1).optional(),
  mediaFileName: z.string().max(240).optional(),
  mediaMimeType: z.string().max(120).optional(),
  mediaByteSize: z.number().int().nonnegative().optional(),
  status: sendStatusSchema,
  notBefore: isoDateSchema,
  reason: z.string().optional(),
  /** Operator is editing this send — cron and workflow must not deliver it. */
  held: z.boolean().optional(),
  /** Vercel Workflow run id when driven by outreachLeadWorkflow. */
  workflowRunId: z.string().optional(),
  createdAt: isoDateSchema,
  /** Last status transition (sending / sent / failed). Used for stuck-send recovery. */
  updatedAt: isoDateSchema.optional(),
  /** When channel accepted the DM (status became sent). */
  sentAt: isoDateSchema.optional(),
}).superRefine((row, ctx) => {
  const hasMedia = Boolean(row.mediaKind && row.mediaUrl?.trim())
  if (!hasMedia && row.body.trim().length < 1) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: 'body is required when no media is attached',
      path: ['body'],
    })
  }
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

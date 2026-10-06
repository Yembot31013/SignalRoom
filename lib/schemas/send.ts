import { z } from 'zod'
import { isoDateSchema } from './common'

export const sendKindSchema = z.enum(['direct', 'group'])
export const sendStatusSchema = z.enum(['queued', 'sending', 'sent', 'deferred', 'blocked', 'failed'])

export const scheduledSendSchema = z.object({
  id: z.string().min(1),
  workspaceId: z.string().min(1),
  listenerId: z.string().min(1),
  channel: z.enum(['whatsapp', 'telegram']),
  kind: sendKindSchema,
  to: z.string().min(1),
  body: z.string().min(1),
  status: sendStatusSchema,
  notBefore: isoDateSchema,
  reason: z.string().optional(),
  createdAt: isoDateSchema,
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

import { z } from 'zod'
import { isoDateSchema } from './common'

export const aiMindCategorySchema = z.enum([
  'should-reach',
  'cant-reach-yet',
  'already-reached',
  'excluded',
  'passive',
])

export const memberStatusSchema = z.enum([
  'high-intent',
  'evaluating',
  'reached-out',
  'excluded',
  'passive',
])

export const groupMessageHistoryItemSchema = z.object({
  id: z.string().min(1),
  text: z.string(),
  time: z.string(),
  direction: z.enum(['received', 'sent']),
  isLeadSignal: z.boolean().optional(),
  deletedAt: isoDateSchema.optional(),
  deliveryStatus: z.enum(['sent', 'delivered', 'read', 'failed']).optional(),
})

export const groupMemberSchema = z.object({
  id: z.string().min(1),
  workspaceId: z.string().min(1),
  listenerId: z.string().min(1),
  channelUserId: z.string().min(1),
  name: z.string().min(1),
  company: z.string(),
  role: z.string().optional(),
  isAdmin: z.boolean().optional(),
  /** WhatsApp/Telegram profile photo URL when available. */
  avatarUrl: z.string().optional(),
  /** WhatsApp about / status text. */
  profileAbout: z.string().optional(),
  profileSyncedAt: isoDateSchema.optional(),
  messagesCount: z.number().int().nonnegative(),
  lastActiveAt: isoDateSchema.optional(),
  status: memberStatusSchema,
  aiMindCategory: aiMindCategorySchema,
  aiMindThought: z.string(),
  lastSnippet: z.string(),
  reasoning: z.string(),
  intentScore: z.number().min(0).max(100).optional(),
  inboxLeadId: z.string().optional(),
  messages: z.array(groupMessageHistoryItemSchema),
})

export type GroupMember = z.infer<typeof groupMemberSchema>
export type AiMindCategory = z.infer<typeof aiMindCategorySchema>

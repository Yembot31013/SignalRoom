import { z } from 'zod'
import { channelSchema, isoDateSchema } from './common'

export const inboxFilterTabSchema = z.enum(['needs-reply', 'got-reply', 'sent'])
export const threadLabelSchema = z.enum([
  'Hot',
  'Interested',
  'Reply scheduled',
  'Needs reply',
  'Send failed',
  'Got reply',
  'Demo Booked',
  'Out of office',
  'Not interested',
  'Wrong number',
  'Sent',
])

export const threadSenderSchema = z.enum(['lead', 'me', 'agent', 'note', 'system'])

export const threadSystemKindSchema = z.enum(['referral_opened', 'referral_existing'])

export const threadMediaKindSchema = z.enum(['video', 'image', 'audio', 'document'])

export const threadMessageSchema = z.object({
  id: z.string().min(1),
  sender: threadSenderSchema,
  /** Caption / body — for media messages this is what shows under the player. */
  text: z.string(),
  time: z.string(),
  status: z.enum(['queued', 'sending', 'sent', 'delivered', 'read', 'failed']).optional(),
  deletedAt: isoDateSchema.optional(),
  authorName: z.string().optional(),
  /** Clickable system badge (e.g. referral handoff). */
  systemKind: threadSystemKindSchema.optional(),
  relatedLeadId: z.string().min(1).optional(),
  relatedLeadName: z.string().optional(),
  /** Outbound/inbound media so inbox matches what landed on WhatsApp/Telegram. */
  mediaKind: threadMediaKindSchema.optional(),
  mediaUrl: z.string().min(1).optional(),
  mediaFileName: z.string().max(240).optional(),
  mediaMimeType: z.string().max(120).optional(),
  mediaByteSize: z.number().int().nonnegative().optional(),
  /** Quoted message when this bubble is a WhatsApp swipe-to-reply. */
  replyToId: z.string().min(1).optional(),
  replyToText: z.string().max(500).optional(),
})

export const leadNoteSchema = z.object({
  id: z.string().min(1),
  author: z.string().min(1),
  text: z.string().min(1),
  time: z.string(),
})

export const leadSchema = z.object({
  id: z.string().min(1),
  workspaceId: z.string().min(1),
  listenerId: z.string().min(1),
  name: z.string().min(1),
  role: z.string(),
  company: z.string(),
  bio: z.string(),
  source: z.string(),
  listenerName: z.string(),
  channel: channelSchema,
  phone: z.string(),
  handle: z.string(),
  email: z.string().optional(),
  /** Profile photo URL mirrored from channel contact lookup. */
  avatarUrl: z.string().optional(),
  profileAbout: z.string().optional(),
  profileSyncedAt: isoDateSchema.optional(),
  inboxStatus: inboxFilterTabSchema,
  threadLabel: threadLabelSchema,
  flaggedAsHot: z.boolean(),
  preview: z.string(),
  timestamp: isoDateSchema,
  unread: z.boolean(),
  starred: z.boolean(),
  intentScore: z.number().min(0).max(100),
  dealEstimate: z.string(),
  signalQuote: z.string(),
  signalContext: z.string(),
  reasons: z.array(z.string()),
  currentDraft: z.string(),
  /** Mind role copied at propose time. Legacy fleet/shipper still accepted. */
  signalRole: z
    .enum(['provider', 'requester', 'unclear', 'fleet', 'shipper'])
    .optional(),
  /** Angle for inbox reply drafts once this lead is approved. */
  outreachDirection: z.string().optional(),
  /** Approve the lead (not each first DM). pending = needs operator OK. */
  leadApproval: z.enum(['pending', 'approved', 'skipped']).default('pending'),
  /** Durable direction from the listener agent for inbox reply drafts. */
  strategyNotes: z.string().optional(),
  memberId: z.string().optional(),
  /**
   * Telegram access_hash for this user (decimal string), cached after a light
   * peer prepare so Send now does not depend on a full archive sync.
   */
  telegramAccessHash: z.string().min(1).optional(),
  messages: z.array(threadMessageSchema),
  notes: z.array(leadNoteSchema),
  autoReply: z
    .object({
      scheduledAt: isoDateSchema,
      draft: z.string(),
    })
    .optional(),
  /** Operator paused this chat. Queued sends stay put until resume. */
  outreachPaused: z.boolean().optional(),
  /** How many quiet follow-ups have already been delivered (not counting first DM). */
  followUpCount: z.number().int().min(0).max(10).optional(),
  /** Post-reply nudges already delivered after they went quiet on our last message. */
  engagedNudgeCount: z.number().int().min(0).max(10).optional(),
})

export type Lead = z.infer<typeof leadSchema>
export type InboxFilterTab = z.infer<typeof inboxFilterTabSchema>
export type ThreadLabel = z.infer<typeof threadLabelSchema>
export type ThreadMessage = z.infer<typeof threadMessageSchema>

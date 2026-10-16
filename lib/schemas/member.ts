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
  /**
   * Telegram access_hash (decimal string) captured when we saw this user in the
   * group — required for cold 1:1 DMs without them messaging us first.
   */
  telegramAccessHash: z.string().min(1).optional(),
  name: z.string().min(1),
  company: z.string(),
  role: z.string().optional(),
  isAdmin: z.boolean().optional(),
  /** Telegram bot / helper account — never a human lead. */
  isBot: z.boolean().optional(),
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
  /** When true, member appears on AI Mind & Insights (agent-committed). */
  inMind: z.boolean().optional(),
  /** First time this member was committed to Mind (preserved across edits). */
  mindAddedAt: isoDateSchema.optional(),
  aiMindUpdatedAt: isoDateSchema.optional(),
  /** Webhook/export flagged this member for agent review — not Mind visibility. */
  needsMindReview: z.boolean().optional(),
  proposedDraft: z.string().optional(),
  outreachDirection: z.string().optional(),
  lastSnippet: z.string(),
  reasoning: z.string(),
  intentScore: z.number().min(0).max(100).optional(),
  /**
   * Dynamic outreach role label for Mind filters (e.g. fleet | shipper | unclear).
   * Computed from name + history — not hardcoded to one workspace product.
   */
  signalRole: z.string().max(40).optional(),
  /**
   * Strongest grounded quote from their group history (UI “no-brainer” evidence).
   * Prefer this over lastSnippet when present.
   */
  evidenceQuote: z.string().max(280).optional(),
  /** Extra supporting quotes for expandable evidence (not the hero). */
  evidenceSnippets: z.array(z.string().max(220)).max(6).optional(),
  /** How many of their messages grounded the last Mind judgment. */
  evidenceMessageCount: z.number().int().nonnegative().optional(),
  /** Short behaviour pattern for draft voice (e.g. “hires riders often, Lagos mainland”). */
  behaviorPattern: z.string().max(220).optional(),
  /** Short operator-facing “how I thought” line (role + key evidence). */
  mindThinking: z.string().max(500).optional(),
  inboxLeadId: z.string().optional(),
  /** When set, first DM is queued for this local send-window instant. */
  outboundScheduledAt: isoDateSchema.optional(),
  messages: z.array(groupMessageHistoryItemSchema),
})

export type GroupMember = z.infer<typeof groupMemberSchema>
export type AiMindCategory = z.infer<typeof aiMindCategorySchema>
export type MemberStatus = z.infer<typeof memberStatusSchema>
export type GroupMessageHistoryItem = z.infer<typeof groupMessageHistoryItemSchema>

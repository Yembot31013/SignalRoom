import { z } from 'zod'
import { channelSchema, isoDateSchema, slugSchema } from './common'

export const listenerStatusSchema = z.enum([
  'draft',
  'connecting',
  'active',
  'paused',
  'review',
])

export const wizardStepSchema = z.enum([
  'channel',
  'connect',
  'group',
  'targeting',
  'review',
])

export const listenerSchema = z.object({
  id: z.string().min(1),
  workspaceId: z.string().min(1),
  slug: slugSchema,
  name: z.string().min(1),
  channel: channelSchema,
  status: listenerStatusSchema,
  groupId: z.string().min(1).optional(),
  groupName: z.string().min(1).optional(),
  /** WhatsApp/Telegram group picture URL when resolved. */
  groupAvatarUrl: z.string().optional(),
  groupAvatarSyncedAt: isoDateSchema.optional(),
  memberCount: z.number().int().nonnegative().optional(),
  connectionId: z.string().min(1).optional(),
  targetingScopeId: z.string().min(1).optional(),
  purposePrompt: z.string().optional(),
  avoidAdmins: z.boolean().default(true),
  modelId: z.string().min(1).optional(),
  /** @deprecated Never post in-group. Kept optional for legacy stored listeners. */
  firstMessage: z.string().optional(),
  activeStreamId: z.string().min(1).nullable(),
  createdAt: isoDateSchema,
  updatedAt: isoDateSchema,
})

export const listenerWizardDraftSchema = z.object({
  id: z.string().min(1),
  workspaceId: z.string().min(1),
  ownerUserId: z.string().min(1),
  step: wizardStepSchema,
  channel: channelSchema.optional(),
  connectionId: z.string().min(1).optional(),
  groupId: z.string().min(1).optional(),
  groupName: z.string().optional(),
  groupAvatarUrl: z.string().optional(),
  targetingScopeId: z.string().min(1).optional(),
  inheritProjectTargeting: z.boolean().default(true),
  purposePrompt: z.string().default(''),
  avoidAdmins: z.boolean().default(true),
  name: z.string(),
  updatedAt: isoDateSchema,
})

export type Listener = z.infer<typeof listenerSchema>
export type ListenerStatus = z.infer<typeof listenerStatusSchema>
export type ListenerWizardDraft = z.infer<typeof listenerWizardDraftSchema>
export type WizardStep = z.infer<typeof wizardStepSchema>

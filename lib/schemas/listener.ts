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
  'first-message',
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
  memberCount: z.number().int().nonnegative().optional(),
  connectionId: z.string().min(1).optional(),
  targetingScopeId: z.string().min(1).optional(),
  modelId: z.string().min(1).optional(),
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
  targetingScopeId: z.string().min(1).optional(),
  inheritProjectTargeting: z.boolean(),
  firstMessage: z.string(),
  name: z.string(),
  updatedAt: isoDateSchema,
})

export type Listener = z.infer<typeof listenerSchema>
export type ListenerStatus = z.infer<typeof listenerStatusSchema>
export type ListenerWizardDraft = z.infer<typeof listenerWizardDraftSchema>
export type WizardStep = z.infer<typeof wizardStepSchema>

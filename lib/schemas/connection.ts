import { z } from 'zod'
import { channelSchema, isoDateSchema } from './common'

export const connectionStatusSchema = z.enum([
  'disconnected',
  'pending',
  'connected',
  'expired',
  'error',
])

export const channelConnectionSchema = z.object({
  id: z.string().min(1),
  workspaceId: z.string().min(1),
  channel: channelSchema,
  status: connectionStatusSchema,
  displayName: z.string().optional(),
  externalAccountId: z.string().optional(),
  sessionRef: z.string().optional(),
  lastError: z.string().optional(),
  connectedAt: isoDateSchema.optional(),
  updatedAt: isoDateSchema,
})

export const channelGroupSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  memberCount: z.number().int().nonnegative(),
  isAdmin: z.boolean(),
  channel: channelSchema,
  /** Group picture when the channel API returns one. */
  avatarUrl: z.string().optional(),
})

export type ChannelConnection = z.infer<typeof channelConnectionSchema>
export type ConnectionStatus = z.infer<typeof connectionStatusSchema>
export type ChannelGroup = z.infer<typeof channelGroupSchema>

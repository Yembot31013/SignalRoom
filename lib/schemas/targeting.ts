import { z } from 'zod'
import { channelSchema } from './common'

export const targetingDimensionSchema = z.object({
  selected: z.array(z.string()),
  description: z.string(),
  suggestions: z.array(z.string()),
})

export const targetingScopeSchema = z.object({
  id: z.string().min(1),
  workspaceId: z.string().min(1),
  name: z.string().min(1),
  isDefault: z.boolean(),
  listenerId: z.string().min(1).optional(),
  parentScopeId: z.string().min(1).optional(),
  purpose: z.string().optional(),
  avoidAdmins: z.boolean().optional(),
  channel: channelSchema.optional(),
  groupName: z.string().optional(),
  bookingLink: z.string().optional(),
  offer: z.string().optional(),
  customerProblem: z.string().optional(),
  exampleClients: z.array(z.string()).optional(),
  positiveCriteria: z.array(z.string()).optional(),
  geography: targetingDimensionSchema,
  companySize: targetingDimensionSchema,
  decisionMakers: targetingDimensionSchema,
  painTriggers: targetingDimensionSchema,
  negativeExclusions: targetingDimensionSchema,
})

export type TargetingDimension = z.infer<typeof targetingDimensionSchema>
export type TargetingScope = z.infer<typeof targetingScopeSchema>

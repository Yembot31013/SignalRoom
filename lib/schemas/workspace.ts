import { z } from 'zod'
import { isoDateSchema, slugSchema } from './common'
import { projectDocsSchema } from './docs'

export const workspaceStatusSchema = z.enum(['generating', 'ready', 'needs_review'])

export const workspaceSchema = z.object({
  id: z.string().min(1),
  ownerUserId: z.string().min(1),
  slug: slugSchema,
  name: z.string().min(1),
  websiteUrl: z.string().url(),
  status: workspaceStatusSchema,
  defaultModelId: z.string().min(1),
  docs: projectDocsSchema,
  createdAt: isoDateSchema,
  updatedAt: isoDateSchema,
})

export type Workspace = z.infer<typeof workspaceSchema>
export type WorkspaceStatus = z.infer<typeof workspaceStatusSchema>

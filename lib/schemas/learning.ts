import { z } from 'zod'
import { isoDateSchema } from './common'

export const learningScopeSchema = z.enum(['workspace', 'listener'])
export const learningStatusSchema = z.enum(['active', 'archived'])
export const learningKindSchema = z.enum([
  'qualification',
  'outreach',
  'followup',
  'exclusion',
  'role',
])
export const learningSourceSchema = z.enum(['operator', 'agent'])

export const learningSchema = z.object({
  id: z.string().min(1),
  workspaceId: z.string().min(1),
  scope: learningScopeSchema,
  listenerId: z.string().min(1).optional(),
  status: learningStatusSchema,
  kind: learningKindSchema,
  title: z.string().min(3).max(80),
  rule: z.string().min(8).max(280),
  when: z.string().max(120).optional(),
  doInstead: z.string().max(200).optional(),
  source: learningSourceSchema,
  evidence: z.string().max(400).optional(),
  createdAt: isoDateSchema,
  updatedAt: isoDateSchema,
})

export type Learning = z.infer<typeof learningSchema>
export type LearningScope = z.infer<typeof learningScopeSchema>
export type LearningStatus = z.infer<typeof learningStatusSchema>
export type LearningKind = z.infer<typeof learningKindSchema>

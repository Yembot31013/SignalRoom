import { z } from 'zod'
import { isoDateSchema } from './common'

export const artifactKindSchema = z.enum(['whatsapp-export', 'file', 'text'])

export const listenerArtifactSchema = z.object({
  id: z.string().min(1),
  workspaceId: z.string().min(1),
  listenerId: z.string().min(1),
  name: z.string().min(1),
  kind: artifactKindSchema,
  contentType: z.string().min(1),
  blobUrl: z.string().min(1),
  pathname: z.string().min(1),
  byteSize: z.number().int().nonnegative(),
  textPreview: z.string().optional(),
  createdAt: isoDateSchema,
})

export type ListenerArtifact = z.infer<typeof listenerArtifactSchema>
export type ArtifactKind = z.infer<typeof artifactKindSchema>

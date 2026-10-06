import { z } from 'zod'
import { getArtifact, listArtifacts } from '@/lib/repos'
import { defineTool } from './types'
import type { AgentToolContext } from './context'

const listSchema = z.object({})
const listOutput = z.object({
  artifacts: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      kind: z.string(),
      textPreview: z.string().optional(),
    }),
  ),
})

const readSchema = z.object({
  artifactId: z.string().min(1),
})
const readOutput = z.object({
  found: z.boolean(),
  name: z.string(),
  kind: z.string(),
  contentType: z.string(),
  text: z.string(),
  note: z.string(),
})

export function createListArtifactsTool(ctx: AgentToolContext) {
  return defineTool({
    name: 'listArtifacts',
    label: 'List attachments',
    description:
      'List WhatsApp exports and files the operator attached to this listener for extra context.',
    inputSchema: listSchema,
    outputSchema: listOutput,
    ui: {
      label: 'Listing attachments',
      summary: () => 'Listing attachments',
    },
    execute: async () => {
      const artifacts = await listArtifacts(ctx.listenerId)
      return {
        artifacts: artifacts.slice(0, 20).map((item) => ({
          id: item.id,
          name: item.name,
          kind: item.kind,
          ...(item.textPreview ? { textPreview: item.textPreview.slice(0, 160) } : {}),
        })),
      }
    },
  })
}

export function createReadArtifactTool(ctx: AgentToolContext) {
  return defineTool({
    name: 'readArtifact',
    label: 'Read attachment',
    description:
      'Read text from an attached WhatsApp export or file (by artifact id). Use after listArtifacts or when the user attaches a chat dump.',
    inputSchema: readSchema,
    outputSchema: readOutput,
    ui: {
      label: 'Reading attachment',
      summary: (input) => {
        const parsed = readSchema.safeParse(input)
        return parsed.success ? `Reading ${parsed.data.artifactId}` : 'Reading attachment'
      },
    },
    execute: async ({ artifactId }) => {
      const artifact = await getArtifact(artifactId)
      if (!artifact || artifact.listenerId !== ctx.listenerId) {
        return {
          found: false,
          name: '',
          kind: '',
          contentType: '',
          text: '',
          note: 'Artifact not found on this listener.',
        }
      }
      if (artifact.blobUrl.startsWith('memory://')) {
        return {
          found: true,
          name: artifact.name,
          kind: artifact.kind,
          contentType: artifact.contentType,
          text: artifact.textPreview ?? '',
          note: artifact.textPreview
            ? 'Demo/memory blob — preview only.'
            : 'No text preview stored for this attachment.',
        }
      }
      try {
        const response = await fetch(artifact.blobUrl)
        if (!response.ok) {
          return {
            found: true,
            name: artifact.name,
            kind: artifact.kind,
            contentType: artifact.contentType,
            text: artifact.textPreview ?? '',
            note: 'Could not fetch blob; using stored preview.',
          }
        }
        const text = (await response.text()).slice(0, 24_000)
        return {
          found: true,
          name: artifact.name,
          kind: artifact.kind,
          contentType: artifact.contentType,
          text,
          note: text.length >= 24_000 ? 'Truncated to 24k chars for the model.' : 'Full text loaded.',
        }
      } catch {
        return {
          found: true,
          name: artifact.name,
          kind: artifact.kind,
          contentType: artifact.contentType,
          text: artifact.textPreview ?? '',
          note: 'Fetch failed; using stored preview.',
        }
      }
    },
  })
}

import { z } from 'zod'
import { evaluateMemberMind } from '@/lib/agent/evaluate-member'
import { mapExportLinesToMembers, parseChatExportText } from '@/lib/channels/chat-export'
import { getArtifact, getListener, getMember, listMembers, saveMember } from '@/lib/repos'
import { defineTool } from './types'
import type { AgentToolContext } from './context'

const inputSchema = z.object({
  artifactId: z.string().min(1),
  evaluateMatched: z
    .boolean()
    .optional()
    .describe('If true, run one holistic evaluate per matched roster member.'),
  addToMind: z.boolean().optional(),
  limit: z.number().int().min(1).max(20).optional(),
})

async function loadArtifactText(artifactId: string, listenerId: string): Promise<string> {
  const artifact = await getArtifact(artifactId)
  if (!artifact || artifact.listenerId !== listenerId) return ''
  if (artifact.textPreview && artifact.blobUrl.startsWith('memory://')) {
    return artifact.textPreview
  }
  try {
    const response = await fetch(artifact.blobUrl)
    if (!response.ok) return artifact.textPreview ?? ''
    const text = await response.text()
    return text.slice(0, 400_000)
  } catch {
    return artifact.textPreview ?? ''
  }
}

export function createIngestChatExportTool(ctx: AgentToolContext) {
  return defineTool({
    name: 'ingestChatExport',
    label: 'Ingest chat export',
    description:
      'Parse an attached WhatsApp/Telegram export, map lines onto current roster only (skip unknown + admins when avoidAdmins), merge history per user, optionally evaluate each matched member once (not per line).',
    inputSchema,
    outputSchema: z.object({
      matchedMembers: z.number(),
      ignoredUnknown: z.number(),
      ignoredAdmins: z.number(),
      evaluated: z.number(),
      memberIds: z.array(z.string()),
      note: z.string(),
    }),
    ui: {
      label: 'Ingesting chat export',
      summary: (input) => {
        const parsed = inputSchema.safeParse(input)
        return parsed.success ? `Export ${parsed.data.artifactId}` : 'Ingest export'
      },
    },
    execute: async (input) => {
      const listener = await getListener(ctx.listenerId)
      if (!listener) {
        return {
          matchedMembers: 0,
          ignoredUnknown: 0,
          ignoredAdmins: 0,
          evaluated: 0,
          memberIds: [],
          note: 'Listener missing.',
        }
      }
      const text = await loadArtifactText(input.artifactId, ctx.listenerId)
      if (!text.trim()) {
        return {
          matchedMembers: 0,
          ignoredUnknown: 0,
          ignoredAdmins: 0,
          evaluated: 0,
          memberIds: [],
          note: 'Artifact empty or unreadable.',
        }
      }
      const lines = parseChatExportText(text)
      const roster = await listMembers(ctx.listenerId)
      const mapped = mapExportLinesToMembers({
        lines,
        roster,
        avoidAdmins: listener.avoidAdmins !== false,
      })
      const limit = input.limit ?? 15
      const patches = mapped.patches.slice(0, limit)
      for (const patch of patches) {
        const member = await getMember(patch.memberId)
        if (!member) continue
        const existingKeys = new Set(
          member.messages.map((row) => `${row.time}|${row.text.slice(0, 80)}`),
        )
        const merged = [
          ...member.messages,
          ...patch.messages.filter(
            (row) => !existingKeys.has(`${row.time}|${row.text.slice(0, 80)}`),
          ),
        ].slice(-80)
        const last = merged[merged.length - 1]
        await saveMember({
          ...member,
          messages: merged,
          messagesCount: Math.max(member.messagesCount, merged.length),
          lastSnippet: last?.text.slice(0, 280) ?? member.lastSnippet,
          lastActiveAt: last?.time ?? member.lastActiveAt,
          needsMindReview: true,
        })
      }

      let evaluated = 0
      if (input.evaluateMatched) {
        for (const patch of patches) {
          const member = await getMember(patch.memberId)
          if (!member) continue
          await evaluateMemberMind({
            member,
            addToMind: input.addToMind,
          })
          evaluated += 1
        }
      }

      return {
        matchedMembers: patches.length,
        ignoredUnknown: mapped.ignoredUnknown,
        ignoredAdmins: mapped.ignoredAdmins,
        evaluated,
        memberIds: patches.map((row) => row.memberId),
        note: input.evaluateMatched
          ? 'Export mapped and evaluated per matched member.'
          : 'Export mapped onto roster history. Call evaluateMembers or evaluateMember next.',
      }
    },
  })
}

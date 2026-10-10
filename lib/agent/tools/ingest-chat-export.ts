import { z } from 'zod'
import { evaluateMemberMind } from '@/lib/agent/evaluate-member'
import {
  EXPORT_ROSTER_HISTORY_KEEP,
  buildRosterPatchesFromExport,
  ingestChatExportToArchive,
  mergeLeanRosterMessages,
} from '@/lib/channels/ingest-export-archive'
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
  /** Max roster members to patch/evaluate this call (archive still gets the full parse). */
  limit: z.number().int().min(1).max(40).optional(),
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
    // Bound parse input — large WhatsApp .txt should be chunked uploads later if needed.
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
      'Parse an attached WhatsApp .txt export into the durable message archive (searchable). Lean-patches known roster members only (last few msgs); unknown speakers stay archive-only until search → ensureArchiveMember. Optionally evaluate matched roster members once.',
    inputSchema,
    outputSchema: z.object({
      parsedLines: z.number(),
      archiveAppended: z.number(),
      archiveSkipped: z.number(),
      archiveMessageCount: z.number(),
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
      const empty = {
        parsedLines: 0,
        archiveAppended: 0,
        archiveSkipped: 0,
        archiveMessageCount: 0,
        matchedMembers: 0,
        ignoredUnknown: 0,
        ignoredAdmins: 0,
        evaluated: 0,
        memberIds: [] as string[],
      }
      const listener = await getListener(ctx.listenerId)
      if (!listener) {
        return { ...empty, note: 'Listener missing.' }
      }
      const text = await loadArtifactText(input.artifactId, ctx.listenerId)
      if (!text.trim()) {
        return { ...empty, note: 'Artifact empty or unreadable.' }
      }

      const roster = await listMembers(ctx.listenerId)
      const ingested = await ingestChatExportToArchive({
        listener,
        text,
        roster,
      })

      const avoidAdmins = listener.avoidAdmins !== false
      const allPatches = buildRosterPatchesFromExport({
        rosterBuckets: ingested.rosterBuckets,
        roster,
        avoidAdmins,
        keep: EXPORT_ROSTER_HISTORY_KEEP,
      })
      const limit = input.limit ?? 25
      const patches = allPatches.slice(0, limit)

      for (const patch of patches) {
        const member = await getMember(patch.memberId)
        if (!member) continue
        const merged = mergeLeanRosterMessages(
          member.messages,
          patch.messages,
          EXPORT_ROSTER_HISTORY_KEEP,
        )
        const last = merged[merged.length - 1]
        await saveMember({
          ...member,
          messages: merged,
          messagesCount: Math.max(member.messagesCount, ingested.archiveMessageCount > 0 ? merged.length : member.messagesCount),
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

      const ignoredAdmins = avoidAdmins
        ? [...ingested.rosterBuckets.keys()].filter((id) => {
            const row = roster.find((m) => m.id === id)
            return row?.isAdmin === true
          }).length
        : 0

      return {
        parsedLines: ingested.parsedLines,
        archiveAppended: ingested.archiveAppended,
        archiveSkipped: ingested.archiveSkipped,
        archiveMessageCount: ingested.archiveMessageCount,
        matchedMembers: patches.length,
        ignoredUnknown: ingested.unknownSendersInArchive,
        ignoredAdmins,
        evaluated,
        memberIds: patches.map((row) => row.memberId),
        note: [
          `Archive +${ingested.archiveAppended} (skipped ${ingested.archiveSkipped} dupes); total ${ingested.archiveMessageCount}.`,
          `Lean roster patched ${patches.length} member(s).`,
          ingested.unknownSendersInArchive > 0
            ? `${ingested.unknownSendersInArchive} unknown sender line(s) stay archive-only — searchGroupMessages → ensureArchiveMember.`
            : 'All lines mapped to known roster senders.',
          input.evaluateMatched
            ? 'Matched members evaluated.'
            : 'Call evaluateMembers / evaluateMember when ready.',
        ].join(' '),
      }
    },
  })
}

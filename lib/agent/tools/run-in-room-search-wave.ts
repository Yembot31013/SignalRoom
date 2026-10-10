import { z } from 'zod'
import {
  assembleWaveSpeakers,
  isWeakWave,
  planSearchAngles,
  type WaveHit,
} from '@/lib/agent/in-room-search-wave'
import { getMessageArchive, searchMessageArchive } from '@/lib/channels/message-archive'
import { getListener, getTargetingScope, listMembers } from '@/lib/repos'
import { defineTool } from './types'
import type { AgentToolContext } from './context'

const inputSchema = z.object({
  reason: z.string().min(1),
  extraQueries: z.array(z.string().min(2).max(80)).max(3).optional(),
  hitsPerAngle: z.number().int().min(3).max(12).optional(),
  maxSpeakers: z.number().int().min(5).max(30).optional(),
  /** When archive wave is weak, note that live probe may help (caller runs searchGroupMessages source=live). */
  suggestLiveIfWeak: z.boolean().optional(),
})

/**
 * One efficient multi-angle wave over the durable archive: plan angles → search → assemble speakers.
 * Does not dump the group; does not call live Telegram unless the operator follows up.
 */
export function createRunInRoomSearchWaveTool(ctx: AgentToolContext) {
  return defineTool({
    name: 'runInRoomSearchWave',
    label: 'In-room search wave',
    description:
      'Run a bounded multi-angle keyword wave over this listener’s durable archive (like a hired researcher). Returns ranked speakers with sample quotes. Prefer this over repeating single keyword searches. If weak, optionally follow with searchGroupMessages source=live (ephemeral). Then ensureArchiveMember → evaluateMember on top handles.',
    inputSchema,
    outputSchema: z.object({
      angles: z.array(z.object({ label: z.string(), query: z.string() })),
      speakerCount: z.number(),
      weak: z.boolean(),
      archiveMessageCount: z.number(),
      speakers: z.array(
        z.object({
          handle: z.string(),
          name: z.string(),
          memberId: z.string().optional(),
          hitCount: z.number(),
          angles: z.array(z.string()),
          sampleQuotes: z.array(z.string()),
        }),
      ),
      note: z.string(),
    }),
    ui: {
      label: 'Running in-room search wave',
      summary: (input) => {
        const parsed = inputSchema.safeParse(input)
        return parsed.success
          ? `Search wave: ${parsed.data.reason.slice(0, 40)}`
          : 'Search wave'
      },
    },
    execute: async (input) => {
      const listener = await getListener(ctx.listenerId)
      const archive = await getMessageArchive(ctx.listenerId)
      const targeting = listener?.targetingScopeId
        ? await getTargetingScope(listener.targetingScopeId)
        : null

      const angles = planSearchAngles({
        purpose: listener?.purposePrompt || targeting?.purpose,
        customerProblem: targeting?.customerProblem,
        offer: targeting?.offer,
        painTriggers: targeting?.painTriggers?.selected,
        positiveCriteria: targeting?.positiveCriteria,
        decisionMakers: targeting?.decisionMakers?.selected,
        extraQueries: input.extraQueries,
        maxAngles: 3,
      })

      if (!archive || archive.messageCount === 0) {
        return {
          angles,
          speakerCount: 0,
          weak: true,
          archiveMessageCount: 0,
          speakers: [],
          note:
            'No searchable history yet. WhatsApp: ask them to export the group chat as .txt and attach it (paperclip), then ingest it. Telegram: pull recent history (Sync), then retry this wave.',
        }
      }

      const roster = await listMembers(ctx.listenerId)
      const byHandle = new Map(roster.map((row) => [row.channelUserId, row]))
      const perAngle = input.hitsPerAngle ?? 8
      const hits: WaveHit[] = []

      for (const angle of angles) {
        const found = await searchMessageArchive(archive, angle.query, { limit: perAngle })
        for (const row of found) {
          const member = byHandle.get(row.senderId)
          hits.push({
            handle: row.senderId,
            name: row.senderName,
            text: row.text,
            time: row.sentAt,
            angle: angle.query,
            source: 'archive',
            ...(member ? { memberId: member.id } : {}),
          })
        }
      }

      const speakers = assembleWaveSpeakers(hits, input.maxSpeakers ?? 15)
      const weak = isWeakWave(speakers, 3)
      const suggestLive = input.suggestLiveIfWeak !== false && weak

      return {
        angles,
        speakerCount: speakers.length,
        weak,
        archiveMessageCount: archive.messageCount,
        speakers,
        note: [
          `In-room wave (${input.reason}): ${angles.length} angle(s) over ${archive.messageCount} archived msgs → ${speakers.length} speaker(s).`,
          weak
            ? 'Wave looks thin — try extraQueries, Sync catch-up, or searchGroupMessages source=live (ephemeral probe).'
            : 'Strong enough to promote/evaluate top handles.',
          suggestLive && weak
            ? 'Suggested next: searchGroupMessages with source=live for one angle, then ensureArchiveMember on new handles.'
            : 'Next: ensureArchiveMember if needed → evaluateMember / evaluateMembers on top speakers.',
        ].join(' '),
      }
    },
  })
}

import { z } from 'zod'
import { listArtifacts, listMembers } from '@/lib/repos'
import { defineTool } from './types'
import type { AgentToolContext } from './context'

const inputSchema = z.object({
  reason: z
    .string()
    .min(1)
    .describe('Why you are checking live roster/message state (e.g. kickoff, status check).'),
})

const outputSchema = z.object({
  memberCount: z.number(),
  speakingCount: z.number(),
  messagesTotal: z.number(),
  excludedCount: z.number(),
  highIntentCount: z.number(),
  artifactCount: z.number(),
  recentSnippets: z.array(
    z.object({
      name: z.string(),
      handle: z.string(),
      snippet: z.string(),
      messagesCount: z.number(),
      status: z.string(),
    }),
  ),
  note: z.string(),
})

/** Live roster + message pulse so the agent can see empty vs active groups without guessing. */
export function createListListenerPulseTool(ctx: AgentToolContext) {
  return defineTool({
    name: 'listListenerPulse',
    label: 'Check listener pulse',
    description:
      'Inspect this listener’s live roster: how many members, how many group messages captured, recent snippets, and attached artifacts. Call on kickoff and whenever you need ground truth before claiming activity.',
    inputSchema,
    outputSchema,
    ui: {
      label: 'Checking listener pulse',
      summary: (input) => {
        const parsed = inputSchema.safeParse(input)
        return parsed.success ? `Pulse: ${parsed.data.reason}` : 'Checking listener pulse'
      },
    },
    execute: async ({ reason }) => {
      const [members, artifacts] = await Promise.all([
        listMembers(ctx.listenerId),
        listArtifacts(ctx.listenerId),
      ])
      const messagesTotal = members.reduce((sum, member) => sum + (member.messagesCount ?? 0), 0)
      const speakingCount = members.filter((member) => (member.messagesCount ?? 0) > 0).length
      const excludedCount = members.filter((member) => member.status === 'excluded').length
      const highIntentCount = members.filter((member) => member.status === 'high-intent').length
      const recentSnippets = [...members]
        .filter((member) => (member.lastSnippet || '').trim().length > 0)
        .sort((a, b) => (b.messagesCount ?? 0) - (a.messagesCount ?? 0))
        .slice(0, 6)
        .map((member) => ({
          name: member.name,
          handle: member.channelUserId,
          snippet: member.lastSnippet.slice(0, 160),
          messagesCount: member.messagesCount,
          status: member.status,
        }))

      let note: string
      if (members.length === 0) {
        note = `No roster yet (${reason}). Wait for webhook sync or ask the operator to re-open the listener wizard.`
      } else if (messagesTotal === 0) {
        note = `Roster has ${members.length} members but 0 captured group messages (${reason}). Stay idle on outreach; invite a WhatsApp/Telegram export via the composer, or wait for live webhook traffic.`
      } else {
        note = `Live pulse ready (${reason}): ${messagesTotal} messages across ${speakingCount} speaking members.`
      }

      return {
        memberCount: members.length,
        speakingCount,
        messagesTotal,
        excludedCount,
        highIntentCount,
        artifactCount: artifacts.length,
        recentSnippets,
        note,
      }
    },
  })
}

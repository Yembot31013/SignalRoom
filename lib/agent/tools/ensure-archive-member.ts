import { z } from 'zod'
import { promoteArchiveSpeaker } from '@/lib/hunt/promote-archive-speaker'
import { waSendableHandle } from '@/lib/channels/sendable-handle'
import { getListener } from '@/lib/repos'
import { defineTool } from './types'
import type { AgentToolContext } from './context'

const inputSchema = z.object({
  handle: z.string().min(1).describe('Telegram user id or @username from search hits.'),
  name: z.string().optional(),
  reason: z.string().min(1),
})

/**
 * Promote an archive-only speaker onto the lean roster so evaluate/propose can run.
 */
export function createEnsureArchiveMemberTool(ctx: AgentToolContext) {
  return defineTool({
    name: 'ensureArchiveMember',
    label: 'Load member from archive',
    description:
      'If searchGroupMessages found a handle not on the lean roster, call this to create/update the roster card from archive messages (bounded). Then getMemberHistory / evaluateMember. Skips bots and already-reached people.',
    inputSchema,
    outputSchema: z.object({
      found: z.boolean(),
      memberId: z.string().optional(),
      name: z.string().optional(),
      handle: z.string().optional(),
      messagesLoaded: z.number(),
      status: z.string().optional(),
      skipped: z.boolean().optional(),
      skipReason: z.string().optional(),
      note: z.string(),
    }),
    ui: {
      label: 'Loading from archive',
      summary: (input) => {
        const parsed = inputSchema.safeParse(input)
        if (!parsed.success) return 'Load from archive'
        return `Archive member: ${parsed.data.handle.slice(0, 24)}`
      },
    },
    execute: async ({ handle, name, reason }) => {
      const listener = await getListener(ctx.listenerId)
      if (!listener) {
        return { found: false, messagesLoaded: 0, note: 'Listener missing.' }
      }

      const promoted = await promoteArchiveSpeaker({
        listenerId: ctx.listenerId,
        handle,
        name,
      })

      if (!promoted.ok) {
        return {
          found: false,
          messagesLoaded: 0,
          note:
            promoted.skipReason === 'not_found'
              ? `No archive rows for ${handle} (${reason}). Try searchGroupMessages again.`
              : 'Listener missing.',
        }
      }

      const member = promoted.member
      if (promoted.skipped) {
        return {
          found: true,
          memberId: member.id,
          name: member.name,
          handle: member.channelUserId,
          messagesLoaded: member.messages.length,
          status: member.status,
          skipped: true,
          skipReason: promoted.skipReason,
          note:
            promoted.skipReason === 'already_contacted'
              ? `${member.name} already has outreach / inbox (${member.status}). Skip and find someone else (${reason}).`
              : `${member.name} is excluded (${member.reasoning}). Pick another handle (${reason}).`,
        }
      }

      const sendableNote =
        listener.channel === 'whatsapp' && !waSendableHandle(member.channelUserId)
          ? ' Handle is not a WhatsApp phone — do not proposeLead / approve until you have a real number.'
          : ''

      return {
        found: true,
        memberId: member.id,
        name: member.name,
        handle: member.channelUserId,
        messagesLoaded: member.messages.length,
        status: member.status,
        note: `Roster card ready for ${member.name} (${member.channelUserId}). Next: getMemberHistory or evaluateMember (${reason}).${sendableNote}`,
      }
    },
  })
}

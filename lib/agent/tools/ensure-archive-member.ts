import { z } from 'zod'
import {
  getMessageArchive,
  listArchiveMessagesBySender,
} from '@/lib/channels/message-archive'
import { shouldExcludeChannelRole } from '@/lib/channels/member-roles'
import { waSendableHandle } from '@/lib/channels/sendable-handle'
import { createId } from '@/lib/ids'
import { getListener, getMemberByHandle, saveMember } from '@/lib/repos'
import { nowIso } from '@/lib/schemas'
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

      const archive = await getMessageArchive(ctx.listenerId)
      const rows = archive
        ? await listArchiveMessagesBySender(archive, handle, { limit: 20 })
        : []

      let member = await getMemberByHandle(ctx.listenerId, handle)
      if (!member && rows.length === 0) {
        return {
          found: false,
          messagesLoaded: 0,
          note: `No archive rows for ${handle} (${reason}). Try searchGroupMessages again.`,
        }
      }

      // WhatsApp: never store `export:Name` as the DM handle — Wassender needs digits.
      const sendable =
        listener.channel === 'whatsapp' ? waSendableHandle(handle) : null
      const rosterHandle = sendable ?? handle
      const displayName = name || rows[0]?.senderName || sendable || handle
      const role = shouldExcludeChannelRole(
        { isBot: member?.isBot, isAdmin: member?.isAdmin },
        { avoidAdmins: listener.avoidAdmins },
      )

      if (!member && sendable) {
        member = await getMemberByHandle(ctx.listenerId, sendable)
      }

      if (!member) {
        member = await saveMember({
          id: createId('mem'),
          workspaceId: listener.workspaceId,
          listenerId: listener.id,
          channelUserId: rosterHandle,
          name: displayName,
          company: '',
          messagesCount: rows.length,
          lastActiveAt: rows[0]?.sentAt ?? nowIso(),
          status: role.exclude ? 'excluded' : 'passive',
          aiMindCategory: role.exclude ? 'excluded' : 'passive',
          aiMindThought: '',
          inMind: false,
          needsMindReview: !role.exclude,
          lastSnippet: rows[0]?.text.slice(0, 280) ?? '',
          reasoning: role.exclude
            ? role.reason
            : 'Promoted from message archive for agent review.',
          messages: rows
            .slice(0, 8)
            .reverse()
            .map((row) => ({
              id: row.id,
              text: row.text.slice(0, 280),
              time: row.sentAt,
              direction: 'received' as const,
              isLeadSignal: false,
            })),
        })
      } else if (rows.length > 0) {
        const known = new Set(member.messages.map((item) => item.id))
        const fresh = rows
          .filter((row) => !known.has(row.id))
          .map((row) => ({
            id: row.id,
            text: row.text.slice(0, 280),
            time: row.sentAt,
            direction: 'received' as const,
            isLeadSignal: false,
          }))
        if (fresh.length > 0) {
          member = await saveMember({
            ...member,
            messagesCount: Math.max(member.messagesCount, member.messages.length + fresh.length),
            lastSnippet: fresh[0]?.text ?? member.lastSnippet,
            lastActiveAt: fresh[0]?.time ?? member.lastActiveAt,
            messages: [...member.messages, ...fresh.reverse()].slice(-12),
          })
        }
      }

      if (
        member.status === 'reached-out' ||
        member.aiMindCategory === 'already-reached' ||
        member.inboxLeadId
      ) {
        return {
          found: true,
          memberId: member.id,
          name: member.name,
          handle: member.channelUserId,
          messagesLoaded: member.messages.length,
          status: member.status,
          skipped: true,
          skipReason: 'already_contacted',
          note: `${member.name} already has outreach / inbox (${member.status}). Skip and find someone else (${reason}).`,
        }
      }

      if (role.exclude || member.status === 'excluded') {
        return {
          found: true,
          memberId: member.id,
          name: member.name,
          handle: member.channelUserId,
          messagesLoaded: member.messages.length,
          status: member.status,
          skipped: true,
          skipReason: 'role_excluded',
          note: `${member.name} is excluded (${role.reason || member.reasoning}). Pick another handle (${reason}).`,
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

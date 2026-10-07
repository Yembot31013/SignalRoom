import { z } from 'zod'
import { enrichMemberProfile, resolveWhatsAppContactProfile } from '@/lib/channels/contact-profile'
import { getListener, getMember, getMemberByHandle, listMembers } from '@/lib/repos'
import { defineTool } from './types'
import type { AgentToolContext } from './context'

const inputSchema = z.object({
  memberId: z.string().min(1).optional().describe('Member id when known from pulse/roster.'),
  handle: z
    .string()
    .min(1)
    .optional()
    .describe('Phone / WhatsApp handle when memberId is unknown.'),
  reason: z.string().min(1).describe('Why you need this contact profile.'),
})

const outputSchema = z.object({
  found: z.boolean(),
  memberId: z.string().optional(),
  handle: z.string(),
  name: z.string(),
  about: z.string().optional(),
  avatarUrl: z.string().optional(),
  status: z.string().optional(),
  note: z.string(),
})

/** Fetch WhatsApp about + profile picture for a roster member (read-only). */
export function createGetMemberProfileTool(ctx: AgentToolContext) {
  return defineTool({
    name: 'getMemberProfile',
    label: 'Get member profile',
    description:
      'Look up a group member’s WhatsApp display name, about/status text, and profile picture URL. May refresh and persist the cached profile on the roster. Call when evaluating a specific person or when the operator asks who someone is.',
    inputSchema,
    outputSchema,
    ui: {
      label: 'Checking member profile',
      summary: (input) => {
        const parsed = inputSchema.safeParse(input)
        if (!parsed.success) return 'Checking member profile'
        const who = parsed.data.handle || parsed.data.memberId || 'member'
        return `Profile: ${who}`
      },
    },
    execute: async ({ memberId, handle, reason }) => {
      let member =
        (memberId ? await getMember(memberId) : null) ??
        (handle ? await getMemberByHandle(ctx.listenerId, handle) : null)

      if (!member && handle) {
        const roster = await listMembers(ctx.listenerId)
        const needle = handle.replace(/\D/g, '')
        member =
          roster.find(
            (row) =>
              row.channelUserId === handle ||
              row.channelUserId.replace(/\D/g, '') === needle ||
              row.name === handle,
          ) ?? null
      }

      if (!member) {
        if (handle) {
          const profile = await resolveWhatsAppContactProfile(handle)
          return {
            found: Boolean(profile.name || profile.about || profile.avatarUrl),
            handle: profile.handle,
            name: profile.name || profile.verifiedName || profile.handle,
            ...(profile.about ? { about: profile.about } : {}),
            ...(profile.avatarUrl ? { avatarUrl: profile.avatarUrl } : {}),
            note: `No roster match for ${handle} (${reason}). Returned live contact lookup only.`,
          }
        }
        return {
          found: false,
          handle: '',
          name: '',
          note: `Member not found (${reason}). Pass memberId from pulse or a phone handle.`,
        }
      }

      if (member.listenerId !== ctx.listenerId) {
        return {
          found: false,
          handle: member.channelUserId,
          name: member.name,
          note: 'Member belongs to a different listener.',
        }
      }

      const listener = await getListener(ctx.listenerId)
      const channel = listener?.channel ?? 'whatsapp'
      const enriched = await enrichMemberProfile(member, channel)
      return {
        found: true,
        memberId: enriched.id,
        handle: enriched.channelUserId,
        name: enriched.name,
        ...(enriched.profileAbout ? { about: enriched.profileAbout } : {}),
        ...(enriched.avatarUrl ? { avatarUrl: enriched.avatarUrl } : {}),
        status: enriched.status,
        note: enriched.avatarUrl
          ? `Profile ready (${reason}).`
          : channel === 'whatsapp'
            ? `Profile synced but no public picture (${reason}).`
            : `Telegram profile pictures are not synced yet (${reason}).`,
      }
    },
  })
}

import { z } from 'zod'
import { createId } from '@/lib/ids'
import { getListener, getMember, saveLead, saveMember } from '@/lib/repos'
import { nowIso } from '@/lib/schemas'
import { defineTool } from './types'
import type { AgentToolContext } from './context'

const inputSchema = z.object({
  memberId: z.string().min(1),
  draft: z.string().min(8).max(1200),
  outreachDirection: z.string().min(12).max(400),
  reason: z.string().min(1),
})

export function createProposeLeadTool(ctx: AgentToolContext) {
  return defineTool({
    name: 'proposeLead',
    label: 'Propose lead',
    description:
      'Create a pending inbox lead from a roster member with draft + outreach direction. Operator must approve before the first DM sends. Links member.inboxLeadId.',
    inputSchema,
    outputSchema: z.object({
      ok: z.boolean(),
      leadId: z.string().optional(),
      memberId: z.string(),
      note: z.string(),
    }),
    ui: {
      label: 'Proposing lead',
      summary: (input) => {
        const parsed = inputSchema.safeParse(input)
        return parsed.success ? `Propose ${parsed.data.memberId}` : 'Propose lead'
      },
    },
    execute: async ({ memberId, draft, outreachDirection, reason }) => {
      const member = await getMember(memberId)
      if (!member || member.listenerId !== ctx.listenerId) {
        return { ok: false, memberId, note: 'Member not found on this listener.' }
      }
      if (member.status === 'excluded' || member.aiMindCategory === 'excluded') {
        return { ok: false, memberId, note: 'Member is excluded.' }
      }
      const listener = await getListener(ctx.listenerId)
      if (!listener) {
        return { ok: false, memberId, note: 'Listener missing.' }
      }
      if (member.inboxLeadId) {
        await saveMember({
          ...member,
          proposedDraft: draft,
          outreachDirection,
          inMind: true,
          aiMindThought:
            member.aiMindThought ||
            `Lead already linked — draft refreshed (${reason}).`,
        })
        return {
          ok: true,
          leadId: member.inboxLeadId,
          memberId,
          note: 'Updated draft on existing linked lead. Awaiting operator approval.',
        }
      }

      const leadId = createId('lead')
      const handle = member.channelUserId
      await saveLead({
        id: leadId,
        workspaceId: ctx.workspaceId,
        listenerId: ctx.listenerId,
        memberId: member.id,
        name: member.name,
        role: member.role ?? '',
        company: member.company || listener.groupName || listener.name,
        bio: member.profileAbout ?? '',
        source: listener.groupName || listener.name,
        listenerName: listener.name,
        channel: listener.channel,
        phone: handle,
        handle,
        ...(member.avatarUrl ? { avatarUrl: member.avatarUrl } : {}),
        ...(member.profileAbout ? { profileAbout: member.profileAbout } : {}),
        inboxStatus: 'needs-reply',
        threadLabel: 'Needs reply',
        flaggedAsHot: member.status === 'high-intent',
        preview: draft.slice(0, 180),
        timestamp: nowIso(),
        unread: true,
        starred: false,
        intentScore: member.intentScore ?? 50,
        dealEstimate: '',
        signalQuote: member.lastSnippet.slice(0, 180),
        signalContext: reason,
        reasons: [reason],
        currentDraft: draft,
        outreachDirection,
        leadApproval: 'pending',
        messages: [],
        notes: [],
      })
      await saveMember({
        ...member,
        inboxLeadId: leadId,
        proposedDraft: draft,
        outreachDirection,
        inMind: true,
        status: member.status === 'passive' ? 'evaluating' : member.status,
        aiMindThought:
          member.aiMindThought ||
          `Proposed for outreach — waiting on operator approval (${reason}).`,
        aiMindUpdatedAt: nowIso(),
      })
      return {
        ok: true,
        leadId,
        memberId,
        note: 'Pending lead created. Operator must approve before send.',
      }
    },
  })
}

import { z } from 'zod'
import { requireUserId } from '@/lib/auth/session'
import { ensureChannelAdapters, getChannelAdapter } from '@/lib/channels'
import { recordSystemDirectSend } from '@/lib/channels/system-dm'
import { AppError, errorResponse, ok } from '@/lib/errors'
import { createId } from '@/lib/ids'
import { getLead, getMember, requireLead, saveLead, saveMember } from '@/lib/repos'
import { nowIso } from '@/lib/schemas'
import { requireCurrentWorkspace } from '@/lib/workspace/current'

const bodySchema = z.object({
  decision: z.enum(['approved', 'skipped']),
  outreachDirection: z.string().optional(),
  draft: z.string().optional(),
})

type Params = { params: Promise<{ id: string }> }

export async function POST(request: Request, { params }: Params): Promise<Response> {
  try {
    const userId = await requireUserId()
    const workspace = await requireCurrentWorkspace(userId)
    const { id } = await params
    const lead = await requireLead(id)
    if (lead.workspaceId !== workspace.id) {
      throw new AppError('forbidden', 'Lead is not in this workspace.')
    }
    const parsed = bodySchema.safeParse(await request.json())
    if (!parsed.success) {
      throw new AppError('validation', parsed.error.issues[0]?.message ?? 'Invalid approval.')
    }
    const direction = (parsed.data.outreachDirection ?? lead.outreachDirection ?? '').trim()
    const draft = (parsed.data.draft ?? lead.currentDraft ?? '').trim()

    if (parsed.data.decision === 'skipped') {
      const next = await saveLead({
        ...lead,
        leadApproval: 'skipped',
        ...(direction ? { outreachDirection: direction } : {}),
      })
      if (lead.memberId) {
        const member = await getMember(lead.memberId)
        if (member) {
          await saveMember({
            ...member,
            aiMindThought: member.aiMindThought || 'Operator skipped outreach for now.',
            aiMindCategory: 'cant-reach-yet',
          })
        }
      }
      return ok({ lead: next })
    }

    if (direction.length < 12) {
      throw new AppError(
        'validation',
        'Add the outreach direction so you know where the first DM will go.',
      )
    }
    if (draft.length < 8) {
      throw new AppError('validation', 'Add the first DM draft before approving.')
    }

    ensureChannelAdapters()
    const adapter = getChannelAdapter(lead.channel)
    const to = lead.phone.trim() || lead.handle.trim()
    let externalId = createId('dm')
    try {
      const sent = await adapter.sendDirectMessage({
        workspaceId: workspace.id,
        to,
        text: draft,
      })
      externalId = sent.externalId || externalId
    } catch (error) {
      // Channel may not be wired yet — still mark approved + record outbound for inbox Sent.
      if (!(error instanceof AppError) || error.code !== 'channel_disconnected') {
        throw error
      }
    }

    const recorded = await recordSystemDirectSend({
      channel: lead.channel,
      leadId: lead.id,
      externalId,
      text: draft,
      sentAt: nowIso(),
      status: 'sent',
    })

    const next = await saveLead({
      ...recorded,
      leadApproval: 'approved',
      outreachDirection: direction,
      currentDraft: draft,
      inboxStatus: recorded.inboxStatus === 'needs-reply' ? recorded.inboxStatus : 'sent',
      threadLabel: recorded.threadLabel === 'Needs reply' ? recorded.threadLabel : 'Sent',
    })

    if (lead.memberId) {
      const member = await getMember(lead.memberId)
      if (member) {
        await saveMember({
          ...member,
          status: 'reached-out',
          aiMindCategory: 'already-reached',
          aiMindThought: 'First DM sent — inbox agent owns replies for this thread.',
          reasoning: 'Handed off after operator approval.',
          proposedDraft: draft,
          outreachDirection: direction,
          inboxLeadId: lead.id,
          inMind: true,
          aiMindUpdatedAt: nowIso(),
          needsMindReview: false,
        })
      }
    }

    return ok({ lead: next })
  } catch (error) {
    return errorResponse(error)
  }
}

export async function GET(_request: Request, { params }: Params): Promise<Response> {
  try {
    const userId = await requireUserId()
    const workspace = await requireCurrentWorkspace(userId)
    const { id } = await params
    const lead = await getLead(id)
    if (!lead || lead.workspaceId !== workspace.id) {
      throw new AppError('not_found', 'Lead not found')
    }
    return ok({ lead })
  } catch (error) {
    return errorResponse(error)
  }
}

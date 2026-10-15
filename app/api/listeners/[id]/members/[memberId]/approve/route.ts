import { z } from 'zod'
import { requireUserId } from '@/lib/auth/session'
import { AppError, errorResponse, ok } from '@/lib/errors'
import { applyLeadApproval } from '@/lib/leads/approve-lead'
import { proposeFromMember } from '@/lib/leads/propose-from-member'
import { syncLeadContactFromMember } from '@/lib/leads/sync-lead-contact'
import { getMember, requireLead, requireListener } from '@/lib/repos'
import { requireCurrentWorkspace } from '@/lib/workspace/current'

const bodySchema = z.object({
  decision: z.enum(['approved', 'skipped']),
  draft: z.string().optional(),
  outreachDirection: z.string().optional(),
  staggerIndex: z.number().int().min(0).max(200).optional(),
})

type Params = { params: Promise<{ id: string; memberId: string }> }

export async function POST(request: Request, { params }: Params): Promise<Response> {
  try {
    const userId = await requireUserId()
    const workspace = await requireCurrentWorkspace(userId)
    const { id: listenerId, memberId } = await params
    const listener = await requireListener(listenerId)
    if (listener.workspaceId !== workspace.id) {
      throw new AppError('forbidden', 'Listener is not in this workspace.')
    }

    const member = await getMember(memberId)
    if (!member || member.listenerId !== listenerId) {
      throw new AppError('not_found', 'Member not found on this listener.')
    }

    const parsed = bodySchema.safeParse(await request.json())
    if (!parsed.success) {
      throw new AppError('validation', parsed.error.issues[0]?.message ?? 'Invalid approval.')
    }

    const draft = (parsed.data.draft ?? member.proposedDraft ?? '').trim()
    const direction = (parsed.data.outreachDirection ?? member.outreachDirection ?? '').trim()

    let leadId = member.inboxLeadId
    if (!leadId) {
      if (draft.length < 8 || direction.length < 12) {
        throw new AppError(
          'validation',
          'Need a draft and outreach direction before approving. Ask the agent to proposeLead first.',
        )
      }
      const proposed = await proposeFromMember({
        workspaceId: workspace.id,
        listenerId,
        memberId,
        draft,
        outreachDirection: direction,
        reason: 'Operator approved from AI Mind',
      })
      if (!proposed.ok || !proposed.leadId) {
        throw new AppError('validation', proposed.note)
      }
      leadId = proposed.leadId
    }

    let lead = await requireLead(leadId)
    if (lead.workspaceId !== workspace.id) {
      throw new AppError('forbidden', 'Lead is not in this workspace.')
    }

    // Refresh member (heal may have upgraded channelUserId) and align lead phone.
    const latestMember = (await getMember(memberId)) ?? member
    const synced = await syncLeadContactFromMember(lead, latestMember)
    lead = synced.lead
    if (parsed.data.decision === 'approved' && lead.channel === 'whatsapp' && !synced.sendable) {
      throw new AppError(
        'validation',
        'This lead has no valid WhatsApp number to send to. Fix the phone/handle before approving.',
      )
    }

    const result = await applyLeadApproval({
      lead,
      workspaceId: workspace.id,
      decision: parsed.data.decision,
      draft,
      outreachDirection: direction,
      staggerIndex: parsed.data.staggerIndex,
    })

    return ok({
      lead: result.lead,
      memberId,
      scheduledSend: result.scheduledSend ?? null,
      workflowRunId: result.workflowRunId ?? null,
    })
  } catch (error) {
    return errorResponse(error)
  }
}

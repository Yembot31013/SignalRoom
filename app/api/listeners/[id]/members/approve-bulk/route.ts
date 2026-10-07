import { z } from 'zod'
import { requireUserId } from '@/lib/auth/session'
import { AppError, errorResponse, ok } from '@/lib/errors'
import { applyLeadApproval } from '@/lib/leads/approve-lead'
import { proposeFromMember } from '@/lib/leads/propose-from-member'
import { getMember, requireLead, requireListener } from '@/lib/repos'
import { requireCurrentWorkspace } from '@/lib/workspace/current'

const bodySchema = z.object({
  memberIds: z.array(z.string().min(1)).min(1).max(40),
})

type Params = { params: Promise<{ id: string }> }

export async function POST(request: Request, { params }: Params): Promise<Response> {
  try {
    const userId = await requireUserId()
    const workspace = await requireCurrentWorkspace(userId)
    const { id: listenerId } = await params
    const listener = await requireListener(listenerId)
    if (listener.workspaceId !== workspace.id) {
      throw new AppError('forbidden', 'Listener is not in this workspace.')
    }

    const parsed = bodySchema.safeParse(await request.json())
    if (!parsed.success) {
      throw new AppError('validation', parsed.error.issues[0]?.message ?? 'Invalid bulk approve.')
    }

    const results: Array<{
      memberId: string
      ok: boolean
      scheduledAt?: string
      error?: string
    }> = []

    let staggerIndex = 0
    for (const memberId of parsed.data.memberIds) {
      try {
        const member = await getMember(memberId)
        if (!member || member.listenerId !== listenerId) {
          results.push({ memberId, ok: false, error: 'Member not found' })
          continue
        }
        if (member.outboundScheduledAt || member.status === 'reached-out') {
          results.push({ memberId, ok: false, error: 'Already scheduled or sent' })
          continue
        }
        const draft = (member.proposedDraft ?? '').trim()
        const direction = (member.outreachDirection ?? '').trim()
        if (draft.length < 8 || direction.length < 12) {
          results.push({ memberId, ok: false, error: 'Missing draft or direction' })
          continue
        }

        let leadId = member.inboxLeadId
        if (!leadId) {
          const proposed = await proposeFromMember({
            workspaceId: workspace.id,
            listenerId,
            memberId,
            draft,
            outreachDirection: direction,
            reason: 'Bulk approve from AI Mind',
          })
          if (!proposed.ok || !proposed.leadId) {
            results.push({ memberId, ok: false, error: proposed.note })
            continue
          }
          leadId = proposed.leadId
        }

        const lead = await requireLead(leadId)
        const result = await applyLeadApproval({
          lead,
          workspaceId: workspace.id,
          decision: 'approved',
          draft,
          outreachDirection: direction,
          staggerIndex,
        })
        staggerIndex += 1
        results.push({
          memberId,
          ok: true,
          scheduledAt: result.scheduledSend?.notBefore,
        })
      } catch (caught) {
        results.push({
          memberId,
          ok: false,
          error: caught instanceof Error ? caught.message : 'Failed',
        })
      }
    }

    return ok({
      approved: results.filter((row) => row.ok).length,
      failed: results.filter((row) => !row.ok).length,
      results,
    })
  } catch (error) {
    return errorResponse(error)
  }
}

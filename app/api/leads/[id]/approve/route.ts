import { z } from 'zod'
import { requireUserId } from '@/lib/auth/session'
import { AppError, errorResponse, ok } from '@/lib/errors'
import { getLead, requireLead, saveLead } from '@/lib/repos'
import { requireCurrentWorkspace } from '@/lib/workspace/current'

const bodySchema = z.object({
  decision: z.enum(['approved', 'skipped']),
  outreachDirection: z.string().optional(),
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
    if (parsed.data.decision === 'approved' && direction.length < 12) {
      throw new AppError(
        'validation',
        'Add the outreach direction so you know where the first DM will go.',
      )
    }
    const next = await saveLead({
      ...lead,
      leadApproval: parsed.data.decision,
      ...(direction ? { outreachDirection: direction } : {}),
      inboxStatus: parsed.data.decision === 'approved' ? lead.inboxStatus : lead.inboxStatus,
    })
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

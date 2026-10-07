import { requireUserId } from '@/lib/auth/session'
import { AppError, errorResponse, ok } from '@/lib/errors'
import { getLead, saveLead } from '@/lib/repos'
import { requireCurrentWorkspace } from '@/lib/workspace/current'

type Params = { params: Promise<{ id: string }> }

/** Mark an inbox thread as opened (clears unread attention badge). */
export async function POST(_request: Request, { params }: Params): Promise<Response> {
  try {
    const userId = await requireUserId()
    const workspace = await requireCurrentWorkspace(userId)
    const { id } = await params
    const lead = await getLead(id)
    if (!lead || lead.workspaceId !== workspace.id) {
      throw new AppError('not_found', 'Lead not found')
    }
    if (!lead.unread) {
      return ok({ lead })
    }
    const next = await saveLead({ ...lead, unread: false })
    return ok({ lead: next })
  } catch (error) {
    return errorResponse(error)
  }
}

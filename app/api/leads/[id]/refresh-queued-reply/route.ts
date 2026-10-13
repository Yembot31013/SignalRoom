import { requireUserId } from '@/lib/auth/session'
import { AppError, errorResponse, ok } from '@/lib/errors'
import { refreshQueuedReplyOnInbound } from '@/lib/leads/refresh-queued-reply'
import { getLead } from '@/lib/repos'
import { requireCurrentWorkspace } from '@/lib/workspace/current'

type Params = { params: Promise<{ id: string }> }

/**
 * Manually re-run the inbound queued-reply refresh for a lead (same path the
 * WhatsApp webhook uses after a new DM). Lets operators test / repair a stuck
 * "Reply scheduled" draft without waiting for another phone message.
 */
export async function POST(_request: Request, { params }: Params): Promise<Response> {
  try {
    const userId = await requireUserId()
    const { id } = await params
    const workspace = await requireCurrentWorkspace(userId)
    const lead = await getLead(id)
    if (!lead || lead.workspaceId !== workspace.id) {
      throw new AppError('not_found', 'Lead not found.')
    }

    const result = await refreshQueuedReplyOnInbound(id)
    const fresh = (await getLead(id)) ?? lead
    return ok({
      ...result,
      lead: fresh,
      autoReply: fresh.autoReply ?? null,
      threadLabel: fresh.threadLabel,
      currentDraft: fresh.currentDraft,
    })
  } catch (error) {
    return errorResponse(error)
  }
}

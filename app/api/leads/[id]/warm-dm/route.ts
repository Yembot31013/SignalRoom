import { requireUserId } from '@/lib/auth/session'
import { AppError, errorResponse, ok } from '@/lib/errors'
import { warmTelegramDmPeer } from '@/lib/leads/warm-telegram-dm'
import { getLead } from '@/lib/repos'
import { requireCurrentWorkspace } from '@/lib/workspace/current'

type Params = { params: Promise<{ id: string }> }

/**
 * Light Telegram peer prepare for Inbox retries — not full listener archive sync.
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

    const result = await warmTelegramDmPeer({
      leadId: id,
      workspaceId: workspace.id,
    })

    if (!result.ready) {
      return ok({
        ready: false,
        error: result.error ?? 'Could not prepare this Telegram contact yet.',
        lead: result.lead,
      })
    }

    return ok({
      ready: true,
      accessHash: result.accessHash ?? null,
      lead: result.lead,
    })
  } catch (error) {
    return errorResponse(error)
  }
}

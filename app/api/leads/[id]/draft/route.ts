import { after } from 'next/server'
import { requireUserId } from '@/lib/auth/session'
import { AppError, errorResponse, ok } from '@/lib/errors'
import { ensureLeadReplyDraft } from '@/lib/leads/ensure-reply-draft'
import { previewReplySendSlot } from '@/lib/leads/schedule-reply'
import { getLead } from '@/lib/repos'
import { requireCurrentWorkspace } from '@/lib/workspace/current'

type Params = { params: Promise<{ id: string }> }

/**
 * Ensure a reply draft for a needs-reply thread and auto-queue it into the
 * WhatsApp send window. Returns immediately when empty and finishes generation
 * in `after()` so closing the tab / leaving the thread does not cancel the write.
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

    const suggestedAt = await previewReplySendSlot({
      leadId: id,
      workspaceId: workspace.id,
    }).catch(() => null)

    const scheduled = lead.autoReply?.draft?.trim()
    const existing = scheduled || lead.currentDraft.trim()
    if (existing) {
      // Sync path: reuse draft and auto-queue if not already on the send window.
      const result = await ensureLeadReplyDraft(id)
      const fresh = (await getLead(id)) ?? lead
      return ok({
        draft: result.draft || existing,
        generated: result.generated,
        generating: false,
        blocked: result.blocked,
        reasons: result.reasons,
        suggestedAt: result.scheduledAt ?? fresh.autoReply?.scheduledAt ?? suggestedAt,
        lead: fresh,
      })
    }

    const needsDraft =
      lead.inboxStatus === 'needs-reply' &&
      lead.messages.some((item) => item.sender === 'lead' && !item.deletedAt)

    if (!needsDraft) {
      return ok({
        draft: '',
        generated: false,
        generating: false,
        blocked: false,
        reasons: [],
        suggestedAt,
        lead,
      })
    }

    after(() => {
      void ensureLeadReplyDraft(id).catch(() => undefined)
    })

    return ok({
      draft: '',
      generated: false,
      generating: true,
      blocked: false,
      reasons: [],
      suggestedAt,
      lead,
    })
  } catch (error) {
    return errorResponse(error)
  }
}

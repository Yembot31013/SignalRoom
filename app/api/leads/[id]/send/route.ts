import { z } from 'zod'
import { requireUserId } from '@/lib/auth/session'
import { AppError, errorResponse, ok } from '@/lib/errors'
import { previewReplySendSlot, scheduleLeadReply } from '@/lib/leads/schedule-reply'
import { getLead } from '@/lib/repos'
import { requireCurrentWorkspace } from '@/lib/workspace/current'

type Params = { params: Promise<{ id: string }> }

const bodySchema = z.object({
  mode: z.enum(['schedule', 'now']),
  draft: z.string().max(2000).optional(),
})

/** Queue a reply for the WhatsApp send window, or deliver immediately. */
export async function POST(request: Request, { params }: Params): Promise<Response> {
  try {
    const userId = await requireUserId()
    const { id } = await params
    const workspace = await requireCurrentWorkspace(userId)
    const lead = await getLead(id)
    if (!lead || lead.workspaceId !== workspace.id) {
      throw new AppError('not_found', 'Lead not found.')
    }
    const parsed = bodySchema.safeParse(await request.json())
    if (!parsed.success) {
      throw new AppError('validation', 'mode must be schedule or now.')
    }

    const result = await scheduleLeadReply({
      leadId: id,
      workspaceId: workspace.id,
      mode: parsed.data.mode,
      draft: parsed.data.draft,
    })

    return ok({
      mode: result.mode,
      delivered: result.delivered,
      scheduledAt: result.scheduledAt,
      sendId: result.scheduledSend.id,
      lead: result.lead,
    })
  } catch (error) {
    return errorResponse(error)
  }
}

/** Preview the next send-window ETA for this lead. */
export async function GET(_request: Request, { params }: Params): Promise<Response> {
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
    })
    return ok({
      suggestedAt,
      autoReplyAt: lead.autoReply?.scheduledAt ?? null,
      currentDraft: lead.currentDraft,
    })
  } catch (error) {
    return errorResponse(error)
  }
}

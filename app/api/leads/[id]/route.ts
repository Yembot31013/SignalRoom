import { z } from 'zod'
import { requireUserId } from '@/lib/auth/session'
import { AppError, errorResponse, ok } from '@/lib/errors'
import { setLeadOutreachState } from '@/lib/leads/set-outreach-state'
import { getLead, saveLead } from '@/lib/repos'
import { setLeadOutboundHold } from '@/lib/schedule/edit-send'
import { queueEngagedNudge } from '@/lib/schedule/engaged-nudge'
import { threadLabelSchema } from '@/lib/schemas'
import { requireCurrentWorkspace } from '@/lib/workspace/current'

type Params = { params: Promise<{ id: string }> }

const patchSchema = z.object({
  threadLabel: threadLabelSchema.optional(),
  starred: z.boolean().optional(),
  flaggedAsHot: z.boolean().optional(),
  currentDraft: z.string().max(2000).optional(),
  outreachPaused: z.boolean().optional(),
  /** true = freeze queued sends while the composer is open. */
  holdOutbound: z.boolean().optional(),
  note: z
    .object({
      text: z.string().min(1).max(2000),
      author: z.string().min(1).max(80).optional(),
    })
    .optional(),
})

/** Update inbox thread metadata filled from the listener (labels, star, notes). */
export async function PATCH(request: Request, { params }: Params): Promise<Response> {
  try {
    const userId = await requireUserId()
    const { id } = await params
    const workspace = await requireCurrentWorkspace(userId)
    const lead = await getLead(id)
    if (!lead || lead.workspaceId !== workspace.id) {
      throw new AppError('not_found', 'Lead not found.')
    }
    const parsed = patchSchema.safeParse(await request.json())
    if (!parsed.success) {
      throw new AppError('validation', 'Invalid lead update.')
    }

    const note = parsed.data.note
      ? {
          id: `note_${Date.now()}`,
          author: parsed.data.note.author?.trim() || 'You',
          text: parsed.data.note.text.trim(),
          time: new Date().toISOString(),
        }
      : null

    let working = lead
    if (parsed.data.outreachPaused === true) {
      const paused = await setLeadOutreachState({
        leadId: lead.id,
        workspaceId: workspace.id,
        action: 'pause',
        reason: 'Chat paused from inbox',
      })
      if (paused.lead) working = paused.lead
    } else if (parsed.data.outreachPaused === false) {
      const resumed = await setLeadOutreachState({
        leadId: lead.id,
        workspaceId: workspace.id,
        action: 'resume',
        reason: 'Chat resumed from inbox',
      })
      if (resumed.lead) working = resumed.lead
    }
    if (parsed.data.holdOutbound !== undefined && parsed.data.outreachPaused !== true) {
      await setLeadOutboundHold(working, parsed.data.holdOutbound)
    }

    const next = await saveLead({
      ...working,
      ...(parsed.data.threadLabel ? { threadLabel: parsed.data.threadLabel } : {}),
      ...(parsed.data.starred !== undefined ? { starred: parsed.data.starred } : {}),
      ...(parsed.data.flaggedAsHot !== undefined
        ? { flaggedAsHot: parsed.data.flaggedAsHot }
        : {}),
      ...(parsed.data.currentDraft !== undefined
        ? { currentDraft: parsed.data.currentDraft }
        : {}),
      ...(note ? { notes: [...working.notes, note].slice(-40) } : {}),
    })

    if (note) {
      try {
        const nudged = await queueEngagedNudge(next, {
          ignoreWindow: true,
          reason: 'Operator note on a quiet thread',
        })
        return ok({ lead: nudged.lead ?? next, nudgeQueued: nudged.queued })
      } catch (error) {
        console.error('Failed to queue engaged nudge after operator note', error)
        return ok({ lead: next, nudgeQueued: false })
      }
    }

    return ok({ lead: next })
  } catch (error) {
    return errorResponse(error)
  }
}

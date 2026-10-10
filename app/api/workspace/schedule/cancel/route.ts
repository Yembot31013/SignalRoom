import { z } from 'zod'
import { requireUserId } from '@/lib/auth/session'
import { AppError, errorResponse, ok } from '@/lib/errors'
import { cancelAllQueuedSends, cancelScheduledSend } from '@/lib/schedule/cancel-send'
import { requireCurrentWorkspace } from '@/lib/workspace/current'

const bodySchema = z.object({
  sendId: z.string().min(1).optional(),
  all: z.boolean().optional(),
  reason: z.string().min(1).max(200).optional(),
})

/**
 * POST { sendId } — cancel one queued send.
 * POST { all: true } — cancel every queued / deferred / sending row in the workspace.
 */
export async function POST(request: Request): Promise<Response> {
  try {
    const userId = await requireUserId()
    const workspace = await requireCurrentWorkspace(userId)
    const parsed = bodySchema.safeParse(await request.json())
    if (!parsed.success) {
      throw new AppError('validation', 'Provide sendId or all: true.')
    }
    if (parsed.data.all) {
      const result = await cancelAllQueuedSends(
        workspace.id,
        parsed.data.reason ?? 'Queue cleared by operator',
      )
      return ok(result)
    }
    if (!parsed.data.sendId) {
      throw new AppError('validation', 'Provide sendId or all: true.')
    }
    const result = await cancelScheduledSend(
      workspace.id,
      parsed.data.sendId,
      parsed.data.reason ?? 'Cancelled by operator',
    )
    if (!result.ok) {
      throw new AppError('validation', result.note)
    }
    return ok(result)
  } catch (error) {
    return errorResponse(error)
  }
}

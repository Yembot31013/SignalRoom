import { z } from 'zod'
import { requireUserId } from '@/lib/auth/session'
import { AppError, errorResponse, ok } from '@/lib/errors'
import {
  listWorkspaceSends,
  requireWorkspaceSchedule,
  saveWorkspaceSchedule,
} from '@/lib/repos'
import { sendWindowSchema } from '@/lib/schemas/schedule'
import { requireCurrentWorkspace } from '@/lib/workspace/current'

const patchSchema = z.object({
  windows: z.array(sendWindowSchema).min(1).max(12),
  staggerMinutes: z.number().int().min(0).max(120).optional(),
})

export async function GET(): Promise<Response> {
  try {
    const userId = await requireUserId()
    const workspace = await requireCurrentWorkspace(userId)
    const schedule = await requireWorkspaceSchedule(workspace.id)
    const sends = await listWorkspaceSends(workspace.id)
    return ok({
      schedule,
      queued: sends.filter((row) => row.status === 'queued' || row.status === 'deferred'),
      recent: sends.filter((row) => row.status === 'sent' || row.status === 'failed').slice(-20),
    })
  } catch (error) {
    return errorResponse(error)
  }
}

export async function PUT(request: Request): Promise<Response> {
  try {
    const userId = await requireUserId()
    const workspace = await requireCurrentWorkspace(userId)
    const parsed = patchSchema.safeParse(await request.json())
    if (!parsed.success) {
      throw new AppError('validation', parsed.error.issues[0]?.message ?? 'Invalid schedule.')
    }
    for (const window of parsed.data.windows) {
      if (window.startHour >= window.endHour) {
        throw new AppError('validation', `${window.label}: start must be before end.`)
      }
    }
    const existing = await requireWorkspaceSchedule(workspace.id)
    const schedule = await saveWorkspaceSchedule({
      ...existing,
      windows: parsed.data.windows,
      staggerMinutes: parsed.data.staggerMinutes ?? existing.staggerMinutes,
    })
    return ok({ schedule })
  } catch (error) {
    return errorResponse(error)
  }
}

import { getKv } from '@/lib/kv'
import { keys } from '@/lib/repos/keys'
import { nowIso, type WorkspaceSchedule } from '@/lib/schemas'
import { workspaceScheduleSchema } from '@/lib/schemas/schedule'
import type { z } from 'zod'

type WorkspaceScheduleInput = z.input<typeof workspaceScheduleSchema>

export async function getWorkspaceSchedule(
  workspaceId: string,
): Promise<WorkspaceSchedule | null> {
  const raw = await getKv().get(keys.workspaceSchedule(workspaceId))
  if (!raw) return null
  const parsed = workspaceScheduleSchema.safeParse(raw)
  return parsed.success ? parsed.data : null
}

export async function saveWorkspaceSchedule(
  schedule: WorkspaceScheduleInput,
): Promise<WorkspaceSchedule> {
  const next = workspaceScheduleSchema.parse({
    ...schedule,
    updatedAt: nowIso(),
  })
  await getKv().set(keys.workspaceSchedule(schedule.workspaceId), next)
  return next
}

export async function requireWorkspaceSchedule(
  workspaceId: string,
): Promise<WorkspaceSchedule> {
  const existing = await getWorkspaceSchedule(workspaceId)
  if (existing && existing.windows.length > 0) return existing
  const { buildWindowsFromGeographies } = await import('@/lib/schedule/geography-windows')
  const { getWorkspace } = await import('@/lib/repos/workspace-repo')
  const workspace = await getWorkspace(workspaceId)
  const labels = [
    ...(workspace?.docs.icp.geographies ?? []),
    ...(workspace?.docs.company.markets ?? []),
    workspace?.docs.company.location.value ?? '',
  ].filter(Boolean)
  const created = await saveWorkspaceSchedule({
    workspaceId,
    windows: buildWindowsFromGeographies(labels),
    staggerMinutes: 8,
    quietFollowUpDays: 5,
    maxFollowUps: 2,
    engagedNudgeDaysAfterRead: 1,
    engagedNudgeDaysIfUnread: 3,
    maxEngagedNudges: 2,
    updatedAt: nowIso(),
  })
  return created
}

import { z } from 'zod'
import { requireUserId } from '@/lib/auth/session'
import { AppError, errorResponse, ok } from '@/lib/errors'
import {
  archiveLearning,
  createLearningInput,
  getLearning,
  listListenerLearnings,
  listWorkspaceLearnings,
  saveLearning,
} from '@/lib/repos/learnings-repo'
import { getListener } from '@/lib/repos'
import { learningKindSchema, learningScopeSchema } from '@/lib/schemas'
import { requireCurrentWorkspace } from '@/lib/workspace/current'

async function assertListenerInWorkspace(
  workspaceId: string,
  listenerId: string | undefined,
): Promise<void> {
  if (!listenerId) return
  const listener = await getListener(listenerId)
  if (!listener || listener.workspaceId !== workspaceId) {
    throw new AppError('forbidden', 'Listener not in this workspace.')
  }
}

const createSchema = z.object({
  title: z.string().min(3).max(80),
  rule: z.string().min(8).max(280),
  kind: learningKindSchema.default('outreach'),
  scope: learningScopeSchema.default('workspace'),
  listenerId: z.string().optional(),
  when: z.string().max(120).optional(),
  doInstead: z.string().max(200).optional(),
})

const updateSchema = z.object({
  learningId: z.string().min(1),
  title: z.string().min(3).max(80).optional(),
  rule: z.string().min(8).max(280).optional(),
  kind: learningKindSchema.optional(),
  when: z.string().max(120).optional(),
  doInstead: z.string().max(200).optional(),
  status: z.enum(['active', 'archived']).optional(),
  listenerId: z.string().optional(),
})

export async function GET(request: Request): Promise<Response> {
  try {
    const userId = await requireUserId()
    const workspace = await requireCurrentWorkspace(userId)
    const url = new URL(request.url)
    const scope = url.searchParams.get('scope') ?? 'all'
    const listenerId = url.searchParams.get('listenerId') ?? undefined
    const status = url.searchParams.get('status') ?? 'active'

    await assertListenerInWorkspace(workspace.id, listenerId)

    let rows =
      scope === 'listener' && listenerId
        ? await listListenerLearnings(listenerId)
        : scope === 'workspace'
          ? await listWorkspaceLearnings(workspace.id)
          : [
              ...(listenerId ? await listListenerLearnings(listenerId) : []),
              ...(await listWorkspaceLearnings(workspace.id)),
            ]

    if (status !== 'all') {
      rows = rows.filter((row) => row.status === status)
    }

    return ok({ learnings: rows, total: rows.length })
  } catch (error) {
    return errorResponse(error)
  }
}

export async function POST(request: Request): Promise<Response> {
  try {
    const userId = await requireUserId()
    const workspace = await requireCurrentWorkspace(userId)
    const parsed = createSchema.safeParse(await request.json())
    if (!parsed.success) {
      throw new AppError('validation', 'Invalid learning payload.')
    }
    if (parsed.data.scope === 'listener' && !parsed.data.listenerId) {
      throw new AppError('validation', 'listenerId required for listener-scoped learnings.')
    }
    await assertListenerInWorkspace(workspace.id, parsed.data.listenerId)
    const learning = await saveLearning(
      createLearningInput({
        workspaceId: workspace.id,
        scope: parsed.data.scope,
        ...(parsed.data.listenerId ? { listenerId: parsed.data.listenerId } : {}),
        kind: parsed.data.kind,
        title: parsed.data.title,
        rule: parsed.data.rule,
        ...(parsed.data.when ? { when: parsed.data.when } : {}),
        ...(parsed.data.doInstead ? { doInstead: parsed.data.doInstead } : {}),
        source: 'operator',
      }),
    )
    return ok({ learning })
  } catch (error) {
    return errorResponse(error)
  }
}

export async function PATCH(request: Request): Promise<Response> {
  try {
    const userId = await requireUserId()
    const workspace = await requireCurrentWorkspace(userId)
    const parsed = updateSchema.safeParse(await request.json())
    if (!parsed.success) {
      throw new AppError('validation', 'Invalid learning update.')
    }
    await assertListenerInWorkspace(workspace.id, parsed.data.listenerId)
    const existing = await getLearning(
      workspace.id,
      parsed.data.learningId,
      parsed.data.listenerId,
    )
    if (!existing || existing.workspaceId !== workspace.id) {
      throw new AppError('not_found', 'Learning not found.')
    }
    if (parsed.data.status === 'archived') {
      const archived = await archiveLearning({
        workspaceId: workspace.id,
        learningId: existing.id,
        listenerId: existing.listenerId,
      })
      return ok({ learning: archived })
    }
    const learning = await saveLearning({
      ...existing,
      ...(parsed.data.title ? { title: parsed.data.title } : {}),
      ...(parsed.data.rule ? { rule: parsed.data.rule } : {}),
      ...(parsed.data.kind ? { kind: parsed.data.kind } : {}),
      ...(parsed.data.when !== undefined ? { when: parsed.data.when } : {}),
      ...(parsed.data.doInstead !== undefined ? { doInstead: parsed.data.doInstead } : {}),
      ...(parsed.data.status ? { status: parsed.data.status } : {}),
    })
    return ok({ learning })
  } catch (error) {
    return errorResponse(error)
  }
}

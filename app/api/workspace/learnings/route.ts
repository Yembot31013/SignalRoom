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
import { learningKindSchema, learningScopeSchema } from '@/lib/schemas'
import { requireCurrentWorkspace } from '@/lib/workspace/current'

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

    let rows =
      scope === 'listener' && listenerId
        ? await listListenerLearnings(listenerId)
        : scope === 'workspace'
          ? await listWorkspaceLearnings(workspace.id)
          : [
              ...(listenerId ? await listListenerLearnings(listenerId) : []),
              ...(await listWorkspaceLearnings(workspace.id)),
            ]

    // Seed default brain when empty workspace list is requested.
    if (scope !== 'listener' && rows.filter((row) => row.scope === 'workspace').length === 0) {
      const { listActiveLearningsForPrompt } = await import('@/lib/repos/learnings-repo')
      await listActiveLearningsForPrompt({ workspaceId: workspace.id })
      rows = [
        ...(listenerId ? await listListenerLearnings(listenerId) : []),
        ...(await listWorkspaceLearnings(workspace.id)),
      ]
      if (scope === 'workspace') {
        rows = rows.filter((row) => row.scope === 'workspace')
      }
    }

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

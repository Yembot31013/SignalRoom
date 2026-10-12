import { requireUserId } from '@/lib/auth/session'
import { errorResponse, ok } from '@/lib/errors'
import { createId } from '@/lib/ids'
import { nowIso } from '@/lib/schemas'
import { getDefaultTargetingScope, getWizardDraft, saveWizardDraft } from '@/lib/repos'
import { buildDefaultListenerPurpose } from '@/lib/listeners/default-purpose'
import { wizardDraftSaveSchema } from '@/lib/listeners/wizard'
import { requireCurrentWorkspace } from '@/lib/workspace/current'

export async function GET(): Promise<Response> {
  try {
    const userId = await requireUserId()
    const workspace = await requireCurrentWorkspace(userId)
    const projectScope = await getDefaultTargetingScope(workspace.id)
    const defaultPurpose = buildDefaultListenerPurpose(projectScope)
    const existing = await getWizardDraft(userId)
    if (existing) {
      if ((existing.purposePrompt ?? '').trim()) return ok(existing)
      // Backfill the best-default purpose so the targeting step is never blank.
      return ok(
        await saveWizardDraft({
          ...existing,
          purposePrompt: defaultPurpose,
        }),
      )
    }
    const created = await saveWizardDraft({
      id: createId('wiz'),
      workspaceId: workspace.id,
      ownerUserId: userId,
      step: 'channel',
      inheritProjectTargeting: true,
      purposePrompt: defaultPurpose,
      avoidAdmins: true,
      name: '',
      updatedAt: nowIso(),
    })
    return ok(created)
  } catch (error) {
    return errorResponse(error)
  }
}

export async function PUT(request: Request): Promise<Response> {
  try {
    const userId = await requireUserId()
    const workspace = await requireCurrentWorkspace(userId)
    const body: unknown = await request.json()
    const parsed = wizardDraftSaveSchema.safeParse(body)
    if (!parsed.success) {
      const first = parsed.error.issues[0]
      return Response.json(
        {
          success: false,
          data: null,
          error: first?.message ?? 'Check this step before continuing.',
          code: 'validation',
        },
        { status: 400 },
      )
    }
    const existing = await getWizardDraft(userId)
    const saved = await saveWizardDraft({
      id: existing?.id ?? createId('wiz'),
      workspaceId: workspace.id,
      ownerUserId: userId,
      step: parsed.data.step,
      inheritProjectTargeting: parsed.data.inheritProjectTargeting,
      purposePrompt: parsed.data.purposePrompt,
      avoidAdmins: parsed.data.avoidAdmins,
      name: parsed.data.name,
      ...(parsed.data.channel ? { channel: parsed.data.channel } : {}),
      ...(parsed.data.connectionId ? { connectionId: parsed.data.connectionId } : {}),
      ...(parsed.data.groupId ? { groupId: parsed.data.groupId } : {}),
      ...(parsed.data.groupName ? { groupName: parsed.data.groupName } : {}),
      ...(parsed.data.groupAvatarUrl
        ? { groupAvatarUrl: parsed.data.groupAvatarUrl }
        : {}),
      ...(parsed.data.targetingScopeId ? { targetingScopeId: parsed.data.targetingScopeId } : {}),
      updatedAt: nowIso(),
    })
    return ok(saved)
  } catch (error) {
    return errorResponse(error)
  }
}

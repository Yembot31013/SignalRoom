import { requireUserId } from '@/lib/auth/session'
import { lintOutreachDraft } from '@/lib/agent/safety-lint'
import { errorResponse, ok } from '@/lib/errors'
import { wizardDraftInputSchema } from '@/lib/listeners/wizard'
import { clearWizardDraft, createListener, getWizardDraft } from '@/lib/repos'
import { requireCurrentWorkspace } from '@/lib/workspace/current'

export async function POST(): Promise<Response> {
  try {
    const userId = await requireUserId()
    const workspace = await requireCurrentWorkspace(userId)
    const draft = await getWizardDraft(userId)
    if (!draft) {
      return Response.json(
        { success: false, data: null, error: 'No wizard draft to launch.', code: 'validation' },
        { status: 400 },
      )
    }
    const parsed = wizardDraftInputSchema.safeParse({
      step: 'review',
      channel: draft.channel,
      connectionId: draft.connectionId,
      groupId: draft.groupId,
      groupName: draft.groupName,
      targetingScopeId: draft.targetingScopeId,
      inheritProjectTargeting: draft.inheritProjectTargeting,
      firstMessage: draft.firstMessage,
      name: draft.name || draft.groupName || 'Listener',
    })
    if (!parsed.success || !parsed.data.channel || !parsed.data.groupId) {
      const first = parsed.success ? undefined : parsed.error.issues[0]
      return Response.json(
        {
          success: false,
          data: null,
          error: first?.message ?? 'Finish channel, group, and first message first.',
          code: 'validation',
        },
        { status: 400 },
      )
    }
    const lint = lintOutreachDraft(parsed.data.firstMessage, 'group')
    if (!lint.ok) {
      return Response.json(
        {
          success: false,
          data: null,
          error: `First message blocked: ${lint.flags.map((flag) => flag.reason).join(', ')}`,
          code: 'safety_blocked',
        },
        { status: 422 },
      )
    }
    const listener = await createListener({
      workspaceId: workspace.id,
      name: parsed.data.name,
      channel: parsed.data.channel,
      status: 'active',
      groupId: parsed.data.groupId,
      groupName: parsed.data.groupName,
      connectionId: parsed.data.connectionId,
      targetingScopeId: parsed.data.targetingScopeId,
      firstMessage: parsed.data.firstMessage,
    })
    await clearWizardDraft(userId)
    return ok(listener)
  } catch (error) {
    return errorResponse(error)
  }
}

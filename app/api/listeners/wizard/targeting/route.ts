import { z } from 'zod'
import { requireUserId } from '@/lib/auth/session'
import { errorResponse, ok } from '@/lib/errors'
import { createId } from '@/lib/ids'
import {
  applySpecializationToScope,
  specializeListenerTargeting,
} from '@/lib/listeners/specialize-targeting'
import { purposeOnlySpecialization } from '@/lib/listeners/targeting-specialize'
import { getDefaultTargetingScope, getWizardDraft, saveTargetingScope, saveWizardDraft } from '@/lib/repos'
import { requireCurrentWorkspace } from '@/lib/workspace/current'

const bodySchema = z.object({
  purposePrompt: z.string().trim().min(3, 'Describe what this listener is for.'),
  avoidAdmins: z.boolean().default(true),
  groupName: z.string().optional(),
})

export async function POST(request: Request): Promise<Response> {
  try {
    const userId = await requireUserId()
    const workspace = await requireCurrentWorkspace(userId)
    const parsed = bodySchema.safeParse(await request.json())
    if (!parsed.success) {
      const first = parsed.error.issues[0]
      return Response.json(
        {
          success: false,
          data: null,
          error: first?.message ?? 'Purpose prompt is required.',
          code: 'validation',
        },
        { status: 400 },
      )
    }
    const emptyDim = { selected: [] as string[], description: '', suggestions: [] as string[] }
    const project = (await getDefaultTargetingScope(workspace.id)) ?? {
      id: 'project-fallback',
      workspaceId: workspace.id,
      name: 'Project defaults',
      isDefault: true,
      geography: emptyDim,
      companySize: emptyDim,
      decisionMakers: emptyDim,
      painTriggers: emptyDim,
      negativeExclusions: emptyDim,
    }

    const specialized = await specializeListenerTargeting({
      docs: workspace.docs,
      projectScope: project,
      purpose: parsed.data.purposePrompt,
      groupName: parsed.data.groupName,
    })

    const scope = await saveTargetingScope(
      applySpecializationToScope(project, specialized, {
        id: createId('tgt'),
        workspaceId: workspace.id,
        purpose: parsed.data.purposePrompt,
        avoidAdmins: parsed.data.avoidAdmins,
      }),
    )

    const draft = await getWizardDraft(userId)
    if (draft) {
      await saveWizardDraft({
        ...draft,
        inheritProjectTargeting: true,
        purposePrompt: parsed.data.purposePrompt,
        avoidAdmins: parsed.data.avoidAdmins,
        targetingScopeId: scope.id,
        name: draft.name || specialized.name,
      })
    }

    return ok({
      scope,
      specialized,
      projectSummary: {
        offer: project.offer ?? '',
        customerProblem: project.customerProblem ?? '',
        geography: project.geography.selected,
        decisionMakers: project.decisionMakers.selected,
        painTriggers: project.painTriggers.selected,
        exclusions: project.negativeExclusions.selected,
      },
      fallbackUsed: specialized.notes.includes('Using project defaults'),
      notes: specialized.notes || purposeOnlySpecialization(project, parsed.data.purposePrompt).notes,
    })
  } catch (error) {
    return errorResponse(error)
  }
}

import { createId } from '@/lib/ids'
import {
  applySpecializationToScope,
  specializeListenerTargeting,
} from '@/lib/listeners/specialize-targeting'
import { purposeOnlySpecialization } from '@/lib/listeners/targeting-specialize'
import { toBriefValues } from '@/lib/listeners/targeting-brief'
import {
  getDefaultTargetingScope,
  getTargetingScope,
  getWorkspace,
  saveListener,
  saveTargetingScope,
} from '@/lib/repos'
import type { Listener, TargetingScope } from '@/lib/schemas'

/**
 * Ensure a listener’s purpose essay is stored on its targeting scope and that
 * custom ICP chips differ from the project defaults when the purpose is rich.
 * Idempotent — skips when purpose already overlays custom criteria.
 */
export async function ensureListenerPurposeTargeting(listener: Listener): Promise<{
  updated: boolean
  scope: TargetingScope | null
}> {
  const purpose = listener.purposePrompt?.trim()
  if (!purpose) {
    const scope = listener.targetingScopeId
      ? await getTargetingScope(listener.targetingScopeId)
      : null
    return { updated: false, scope }
  }

  const workspace = await getWorkspace(listener.workspaceId)
  if (!workspace) return { updated: false, scope: null }

  const project = await getDefaultTargetingScope(listener.workspaceId)
  if (!project) return { updated: false, scope: null }

  let scope = listener.targetingScopeId
    ? await getTargetingScope(listener.targetingScopeId)
    : null

  const projectValues = toBriefValues(project)
  const listenerValues = toBriefValues(scope)
  const hasCustomOverlay =
    JSON.stringify(listenerValues.positiveCriteria) !==
      JSON.stringify(projectValues.positiveCriteria) ||
    JSON.stringify(listenerValues.negativeExclusions) !==
      JSON.stringify(projectValues.negativeExclusions)

  const purposeAlreadyStored =
    Boolean(scope?.purpose?.trim()) &&
    scope!.purpose!.trim().length >= Math.min(purpose.length, 80)

  if (scope && hasCustomOverlay && purposeAlreadyStored) {
    return { updated: false, scope }
  }

  const specialized = await specializeListenerTargeting({
    docs: workspace.docs,
    projectScope: project,
    purpose,
    groupName: listener.groupName,
  })

  const next = applySpecializationToScope(project, specialized, {
    id: scope?.id ?? createId('tgt'),
    workspaceId: listener.workspaceId,
    listenerId: listener.id,
    purpose,
    avoidAdmins: listener.avoidAdmins !== false,
  })

  scope = await saveTargetingScope({
    ...next,
    ...(scope?.channel ? { channel: scope.channel } : { channel: listener.channel }),
    ...(listener.groupName ? { groupName: listener.groupName } : {}),
  })

  if (listener.targetingScopeId !== scope.id) {
    await saveListener({ ...listener, targetingScopeId: scope.id, purposePrompt: purpose })
  } else if (!listener.purposePrompt?.trim()) {
    await saveListener({ ...listener, purposePrompt: purpose })
  }

  return { updated: true, scope }
}

export function purposeOverlayNotes(project: TargetingScope, purpose: string): string {
  return purposeOnlySpecialization(project, purpose).notes
}

import { createId } from '@/lib/ids'
import { mergeTargetingWithProject } from '@/lib/listeners/merge-targeting'
import { targetingFromProjectDocs } from '@/lib/listeners/targeting-specialize'
import type { ProjectDocs, TargetingScope } from '@/lib/schemas'

/** Fill blank targeting fields from workspace docs + project defaults. */
export function hydrateTargetingScopes(
  workspaceId: string,
  docs: ProjectDocs,
  scopes: TargetingScope[],
): TargetingScope[] {
  const fromDocs = targetingScopeFromDocs(workspaceId, docs, {
    id: `tgt_default_${workspaceId}`,
    name: 'Project defaults',
  })
  const project = scopes.find((scope) => scope.isDefault) ?? null
  const projectFilled = mergeTargetingWithProject(project, fromDocs) ?? fromDocs

  if (scopes.length === 0) {
    return [{ ...projectFilled, id: fromDocs.id, isDefault: true, name: fromDocs.name }]
  }

  return scopes.map((scope) => {
    if (scope.isDefault) {
      return mergeTargetingWithProject(scope, fromDocs) ?? scope
    }
    return mergeTargetingWithProject(scope, projectFilled) ?? scope
  })
}

export function targetingScopeFromDocs(
  workspaceId: string,
  docs: ProjectDocs,
  options?: { id?: string; name?: string },
): TargetingScope {
  const built = targetingFromProjectDocs(workspaceId, docs, options)
  return {
    id: built.id ?? createId('tgt'),
    workspaceId: built.workspaceId,
    name: built.name,
    isDefault: built.isDefault,
    listenerId: built.listenerId,
    parentScopeId: built.parentScopeId,
    purpose: built.purpose,
    avoidAdmins: built.avoidAdmins ?? true,
    channel: built.channel,
    groupName: built.groupName,
    bookingLink: built.bookingLink,
    offer: built.offer,
    customerProblem: built.customerProblem,
    exampleClients: built.exampleClients ?? [],
    positiveCriteria: built.positiveCriteria ?? [],
    geography: built.geography,
    companySize: built.companySize,
    decisionMakers: built.decisionMakers,
    painTriggers: built.painTriggers,
    negativeExclusions: built.negativeExclusions,
  }
}

export function targetingNeedsPersist(
  before: TargetingScope | null | undefined,
  after: TargetingScope,
): boolean {
  if (!before) return true
  return JSON.stringify(normalizeForCompare(before)) !== JSON.stringify(normalizeForCompare(after))
}

function normalizeForCompare(scope: TargetingScope) {
  return {
    bookingLink: scope.bookingLink ?? '',
    offer: scope.offer ?? '',
    customerProblem: scope.customerProblem ?? '',
    exampleClients: scope.exampleClients ?? [],
    positiveCriteria: scope.positiveCriteria ?? [],
    purpose: scope.purpose ?? '',
    avoidAdmins: scope.avoidAdmins !== false,
    geography: scope.geography,
    companySize: scope.companySize,
    decisionMakers: scope.decisionMakers,
    painTriggers: scope.painTriggers,
    negativeExclusions: scope.negativeExclusions,
  }
}

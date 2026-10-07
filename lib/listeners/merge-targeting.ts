import type { TargetingDimension, TargetingScope } from '@/lib/schemas'

/** Fill empty listener fields from project defaults so the brief/hub never look blank. */
export function mergeTargetingWithProject(
  listener: TargetingScope | null | undefined,
  project: TargetingScope | null | undefined,
): TargetingScope | null {
  if (!listener && !project) return null
  if (!listener) return project ?? null
  if (!project) return listener

  return {
    ...listener,
    bookingLink: pickString(listener.bookingLink, project.bookingLink),
    offer: pickString(listener.offer, project.offer),
    customerProblem: pickString(listener.customerProblem, project.customerProblem),
    exampleClients: pickList(listener.exampleClients, project.exampleClients),
    positiveCriteria: pickList(listener.positiveCriteria, project.positiveCriteria),
    geography: mergeDimension(listener.geography, project.geography),
    companySize: mergeDimension(listener.companySize, project.companySize),
    decisionMakers: mergeDimension(listener.decisionMakers, project.decisionMakers),
    painTriggers: mergeDimension(listener.painTriggers, project.painTriggers),
    negativeExclusions: mergeDimension(listener.negativeExclusions, project.negativeExclusions),
    purpose: pickString(listener.purpose, project.purpose),
    avoidAdmins: listener.avoidAdmins ?? project.avoidAdmins,
  }
}

function pickString(primary?: string, fallback?: string): string | undefined {
  const left = primary?.trim()
  if (left) return left
  const right = fallback?.trim()
  return right || undefined
}

function pickList(primary?: string[], fallback?: string[]): string[] | undefined {
  if (primary && primary.length > 0) return primary
  if (fallback && fallback.length > 0) return fallback
  return primary ?? fallback
}

function mergeDimension(
  primary: TargetingDimension,
  fallback: TargetingDimension,
): TargetingDimension {
  const selected = primary.selected.length > 0 ? primary.selected : fallback.selected
  const description = primary.description.trim() || fallback.description.trim()
  const suggestions =
    primary.suggestions.length > 0 ? primary.suggestions : fallback.suggestions
  return { selected, description, suggestions }
}

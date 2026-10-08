import { z } from 'zod'
import { extractPurposeOverlay } from '@/lib/listeners/purpose-overlay'
import type { ProjectDocs, TargetingScope } from '@/lib/schemas'

export const specializedTargetingSchema = z.object({
  name: z.string().min(2),
  offer: z.string(),
  customerProblem: z.string(),
  positiveCriteria: z.array(z.string()),
  geography: z.array(z.string()),
  companySize: z.array(z.string()),
  decisionMakers: z.array(z.string()),
  painTriggers: z.array(z.string()),
  negativeExclusions: z.array(z.string()),
  notes: z.string(),
})

export type SpecializedTargeting = z.infer<typeof specializedTargetingSchema>

export function emptyDimension(selected: string[] = [], description = '') {
  return {
    selected,
    description,
    suggestions: selected,
  }
}

export function targetingFromProjectDocs(
  workspaceId: string,
  docs: ProjectDocs,
  options?: { id?: string; name?: string },
): Omit<TargetingScope, 'id'> & { id?: string } {
  return {
    ...(options?.id ? { id: options.id } : {}),
    workspaceId,
    name: options?.name ?? 'Project defaults',
    isDefault: true,
    bookingLink: docs.commercial.calendarLink.value || undefined,
    offer: docs.positioning.oneLiner.value || docs.company.description.value || undefined,
    customerProblem: docs.positioning.problem.value || undefined,
    exampleClients: docs.positioning.exampleClients,
    positiveCriteria: docs.icp.painTriggers,
    geography: emptyDimension(docs.icp.geographies, docs.company.location.value),
    companySize: emptyDimension(
      docs.icp.companySize.value ? [docs.icp.companySize.value] : [],
      docs.icp.companySize.value,
    ),
    decisionMakers: emptyDimension(docs.icp.decisionMakers),
    painTriggers: emptyDimension(docs.icp.painTriggers, docs.positioning.problem.value),
    negativeExclusions: emptyDimension(docs.icp.exclusions, docs.positioning.whoItsNotFor.value),
  }
}

/** Keep specialization inside the project envelope — never invent markets/buyers outside docs. */
export function clampSpecializationToProject(
  project: TargetingScope,
  specialized: SpecializedTargeting,
): SpecializedTargeting {
  const geoAllowed = new Set(project.geography.selected.map(normalize))
  const buyerAllowed = new Set(project.decisionMakers.selected.map(normalize))
  const painAllowed = new Set(project.painTriggers.selected.map(normalize))
  const sizeAllowed = new Set(project.companySize.selected.map(normalize))
  const exclusionBase = project.negativeExclusions.selected

  const geography = specialized.geography.filter((item) => geoAllowed.has(normalize(item)))
  const decisionMakers = specialized.decisionMakers.filter((item) =>
    buyerAllowed.size === 0 ? true : buyerAllowed.has(normalize(item)),
  )
  const painTriggers = specialized.painTriggers.filter((item) =>
    painAllowed.size === 0 ? true : painAllowed.has(normalize(item)),
  )
  const companySize = specialized.companySize.filter((item) =>
    sizeAllowed.size === 0 ? true : sizeAllowed.has(normalize(item)),
  )

  return {
    ...specialized,
    offer: sanitizeSentence(specialized.offer) || project.offer || '',
    customerProblem:
      sanitizeSentence(specialized.customerProblem) || project.customerProblem || '',
    geography: shortChips(
      geography.length > 0 ? geography : project.geography.selected,
    ),
    decisionMakers: shortChips(
      decisionMakers.length > 0 ? decisionMakers : project.decisionMakers.selected,
    ),
    painTriggers: shortChips(
      painTriggers.length > 0 ? painTriggers : project.painTriggers.selected,
    ),
    companySize: shortChips(
      companySize.length > 0 ? companySize : project.companySize.selected,
    ),
    negativeExclusions: shortChips(
      uniqueStrings([...exclusionBase, ...specialized.negativeExclusions]),
    ),
    positiveCriteria: shortChips(
      uniqueStrings([...(project.positiveCriteria ?? []), ...specialized.positiveCriteria]),
    ),
  }
}

export function applySpecializationToScope(
  project: TargetingScope,
  specialized: SpecializedTargeting,
  options: {
    id: string
    workspaceId: string
    listenerId?: string
    purpose: string
    avoidAdmins: boolean
  },
): TargetingScope {
  const clamped = clampSpecializationToProject(project, specialized)
  return {
    id: options.id,
    workspaceId: options.workspaceId,
    name: clamped.name,
    isDefault: false,
    listenerId: options.listenerId,
    parentScopeId: project.id,
    purpose: options.purpose,
    avoidAdmins: options.avoidAdmins,
    bookingLink: project.bookingLink,
    offer: clamped.offer || project.offer,
    customerProblem: clamped.customerProblem || project.customerProblem,
    exampleClients: project.exampleClients,
    positiveCriteria: clamped.positiveCriteria,
    geography: emptyDimension(clamped.geography, project.geography.description),
    companySize: emptyDimension(clamped.companySize, project.companySize.description),
    decisionMakers: emptyDimension(clamped.decisionMakers, project.decisionMakers.description),
    painTriggers: emptyDimension(clamped.painTriggers, project.painTriggers.description),
    negativeExclusions: emptyDimension(
      clamped.negativeExclusions,
      project.negativeExclusions.description,
    ),
  }
}

export function purposeOnlySpecialization(
  project: TargetingScope,
  purpose: string,
): SpecializedTargeting {
  const trimmed = purpose.trim()
  const overlay = extractPurposeOverlay(trimmed)
  // Short one-liners still become a single chip; long essays contribute extracted bullets.
  const purposeChip =
    trimmed && trimmed.length <= 72 && !trimmed.includes('\n') ? trimmed : undefined
  return {
    name: trimmed ? `${trimmed.slice(0, 48)}` : `${project.name} listener`,
    offer: project.offer ?? '',
    customerProblem: project.customerProblem ?? '',
    positiveCriteria: [
      ...(project.positiveCriteria ?? []),
      ...(purposeChip ? [purposeChip] : []),
      ...overlay.positiveCriteria,
    ],
    geography: [...project.geography.selected],
    companySize: [...project.companySize.selected],
    decisionMakers: [...project.decisionMakers.selected],
    painTriggers: [...project.painTriggers.selected],
    negativeExclusions: [
      ...project.negativeExclusions.selected,
      ...overlay.negativeExclusions,
    ],
    notes: trimmed
      ? `Listener purpose overlay applied (${overlay.positiveCriteria.length} criteria, ${overlay.negativeExclusions.length} exclusions). Full purpose text is stored on the listener for the agent.`
      : 'Using project defaults as-is.',
  }
}

function normalize(value: string): string {
  return value.trim().toLowerCase()
}

function uniqueStrings(values: string[]): string[] {
  const seen = new Set<string>()
  const out: string[] = []
  for (const value of values) {
    const trimmed = value.trim()
    if (!trimmed) continue
    const key = normalize(trimmed)
    if (seen.has(key)) continue
    seen.add(key)
    out.push(trimmed)
  }
  return out
}

/** Drop paragraph-sized AI dumps from chip fields. */
function shortChips(values: string[]): string[] {
  return uniqueStrings(values)
    .map((value) => (value.length > 90 ? `${value.slice(0, 87).trim()}…` : value))
    .filter((value) => value.split(/\s+/).length <= 18)
}

function sanitizeSentence(value: string): string {
  const trimmed = value.trim()
  if (!trimmed) return ''
  if (trimmed.length <= 280) return trimmed
  return `${trimmed.slice(0, 277).trim()}…`
}

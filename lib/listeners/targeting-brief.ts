import type { TargetingDimension, TargetingScope } from '@/lib/schemas'

export const TARGETING_SECTION_KEYS = [
  'bookingLink',
  'offer',
  'customerProblem',
  'geography',
  'companySize',
  'decisionMakers',
  'painTriggers',
  'negativeExclusions',
  'positiveCriteria',
  'exampleClients',
] as const

export type TargetingSectionKey = (typeof TARGETING_SECTION_KEYS)[number]
export type SectionMode = 'project' | 'custom'
export type SectionModes = Record<TargetingSectionKey, SectionMode>

type DimensionSource = Partial<TargetingDimension> & { selected: string[] }

/** Targeting scope shape the listener page works with (a loose view of `TargetingScope`). */
export type TargetingBriefSource = Partial<
  Omit<
    TargetingScope,
    'geography' | 'companySize' | 'decisionMakers' | 'painTriggers' | 'negativeExclusions'
  >
> & {
  geography: DimensionSource
  companySize: DimensionSource
  decisionMakers: DimensionSource
  painTriggers: DimensionSource
  negativeExclusions: DimensionSource
}

/** Flat, normalized values for each brief section. */
export type BriefValues = {
  bookingLink: string
  offer: string
  customerProblem: string
  geography: string[]
  companySize: string[]
  decisionMakers: string[]
  painTriggers: string[]
  negativeExclusions: string[]
  positiveCriteria: string[]
  exampleClients: string[]
}

type DimensionKey = 'geography' | 'companySize' | 'decisionMakers' | 'painTriggers' | 'negativeExclusions'

const DIMENSION_KEYS: readonly DimensionKey[] = [
  'geography',
  'companySize',
  'decisionMakers',
  'painTriggers',
  'negativeExclusions',
]

/** Trim / collapse whitespace and drop duplicates so chip keys and saves stay stable. */
export function uniqueStrings(values: readonly string[]): string[] {
  const seen = new Set<string>()
  const out: string[] = []
  for (const raw of values) {
    if (typeof raw !== 'string') continue
    const normalized = raw.normalize('NFC').trim().replace(/\s+/g, ' ')
    if (!normalized || seen.has(normalized)) continue
    seen.add(normalized)
    out.push(normalized)
  }
  return out
}

export function toBriefValues(source: TargetingBriefSource | null | undefined): BriefValues {
  return {
    bookingLink: source?.bookingLink?.trim() ?? '',
    offer: source?.offer?.trim() ?? '',
    customerProblem: source?.customerProblem?.trim() ?? '',
    geography: uniqueStrings(source?.geography.selected ?? []),
    companySize: uniqueStrings(source?.companySize.selected ?? []),
    decisionMakers: uniqueStrings(source?.decisionMakers.selected ?? []),
    painTriggers: uniqueStrings(source?.painTriggers.selected ?? []),
    negativeExclusions: uniqueStrings(source?.negativeExclusions.selected ?? []),
    positiveCriteria: uniqueStrings(source?.positiveCriteria ?? []),
    exampleClients: uniqueStrings(source?.exampleClients ?? []),
  }
}

function sectionDiffers(
  key: TargetingSectionKey,
  project: BriefValues,
  listener: BriefValues,
): boolean {
  const left = listener[key]
  const right = project[key]
  if (typeof left === 'string' && typeof right === 'string') {
    return left.trim().length > 0 && left.trim() !== right.trim()
  }
  if (Array.isArray(left) && Array.isArray(right)) {
    return left.length > 0 && JSON.stringify(left) !== JSON.stringify(right)
  }
  return false
}

/** A section starts as `custom` only when the listener has a non-empty value differing from the project's. */
export function deriveSectionModes(project: BriefValues, listener: BriefValues): SectionModes {
  return Object.fromEntries(
    TARGETING_SECTION_KEYS.map((key) => [key, sectionDiffers(key, project, listener) ? 'custom' : 'project']),
  ) as SectionModes
}

export function setAllSectionModes(mode: SectionMode): SectionModes {
  return Object.fromEntries(TARGETING_SECTION_KEYS.map((key) => [key, mode])) as SectionModes
}

export function countSectionModes(modes: SectionModes): { custom: number; project: number } {
  const custom = TARGETING_SECTION_KEYS.filter((key) => modes[key] === 'custom').length
  return { custom, project: TARGETING_SECTION_KEYS.length - custom }
}

/** The value in effect for each section: the custom value when customized, otherwise the project's. */
export function resolveEffectiveValues(
  modes: SectionModes,
  project: BriefValues,
  custom: BriefValues,
): BriefValues {
  return Object.fromEntries(
    TARGETING_SECTION_KEYS.map((key) => [key, modes[key] === 'custom' ? custom[key] : project[key]]),
  ) as BriefValues
}

function buildDimension(
  key: DimensionKey,
  selected: string[],
  project: TargetingBriefSource | null | undefined,
  listener: TargetingBriefSource | null | undefined,
): TargetingDimension {
  const source = listener?.[key] ?? project?.[key]
  return {
    selected,
    description: source?.description ?? '',
    suggestions: source?.suggestions ?? project?.[key]?.suggestions ?? [],
  }
}

export type BuildScopeInput = {
  scopeId: string
  workspaceId: string
  listenerName: string
  modes: SectionModes
  project: TargetingBriefSource | null | undefined
  listener: TargetingBriefSource | null | undefined
  custom: BriefValues
  /** Full listener purpose essay — always custom for this listener when set. */
  purpose?: string
}

/** Builds the listener-level scope persisted by Save & Attune (effective values per section). */
export function buildTargetingScope(input: BuildScopeInput): TargetingScope {
  const { scopeId, workspaceId, listenerName, modes, project, listener, custom } = input
  const effective = resolveEffectiveValues(modes, toBriefValues(project), custom)
  const dimensions = Object.fromEntries(
    DIMENSION_KEYS.map((key) => [key, buildDimension(key, effective[key], project, listener)]),
  ) as Record<DimensionKey, TargetingDimension>
  const purpose = (input.purpose ?? listener?.purpose ?? '').trim()

  return {
    id: scopeId,
    workspaceId,
    name: listener?.name?.trim() || listenerName,
    isDefault: false,
    ...(listener?.listenerId ? { listenerId: listener.listenerId } : {}),
    ...(listener?.parentScopeId ? { parentScopeId: listener.parentScopeId } : {}),
    ...(listener?.channel ? { channel: listener.channel } : {}),
    ...(listener?.groupName ? { groupName: listener.groupName } : {}),
    ...(purpose ? { purpose } : {}),
    ...(listener?.avoidAdmins !== undefined ? { avoidAdmins: listener.avoidAdmins } : {}),
    bookingLink: effective.bookingLink,
    offer: effective.offer,
    customerProblem: effective.customerProblem,
    exampleClients: effective.exampleClients,
    positiveCriteria: effective.positiveCriteria,
    ...dimensions,
  }
}

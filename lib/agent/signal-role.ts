/**
 * Classify logistics-group speakers so we don't call every A→B poster a fleet —
 * and don't call every logistics *company* a one-off shipper either.
 *
 * Roles are product vocabulary for THIS domain; workspaces with other ICPs still
 * get `unclear` when history doesn't match, and drafts follow the targeting brief.
 */

export type SignalRole = 'fleet' | 'shipper' | 'provider' | 'requester' | 'unclear'

/** Operator-facing label for Mind filters / badges. */
export function formatSignalRoleLabel(role: string | undefined): string {
  const normalized = (role || 'unclear').trim().toLowerCase()
  if (normalized === 'provider' || normalized === 'fleet') return 'Provider'
  if (normalized === 'requester' || normalized === 'shipper') return 'Requester'
  if (normalized === 'unclear') return 'Not sure yet'
  // Future / workspace-custom roles stay title-cased.
  return normalized.replace(/[-_]/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())
}

/** Capacity / company language — NOT bare words like "logistics" or "dispatch". */
const FLEET_PATTERNS: RegExp[] = [
  /\bwe(?:'re| are)\s+available\b/i,
  /\bavailable for (?:your |all )?(?:jobs?|deliveries)\b/i,
  /\b(?:our|my)\s+(?:riders?|fleet|drivers?|logistics)\b/i,
  /\bwe cover\b/i,
  /\breach out to us\b/i,
  /\bkindly reach out\b/i,
  /\bour\s+fleet\b/i,
  /\bwe\s+(?:run|manage|operate)\s+(?:a\s+)?(?:fleet|riders?|drivers?)\b/i,
  /** Fleet offering coverage: “Rider at X send us to Y / Z / …” */
  /\brider\s+at\b.+\bsend\s+us\s+to\b/i,
  /\bsend\s+us\s+to\b/i,
  /\bwe\s+(?:do|take|cover)\s+(?:deliveries|jobs|routes)\b/i,
  /\b(?:hiring|need(?:s|ed)?)\s+(?:experienced\s+)?(?:dispatch\s+)?riders?\b/i,
]

const SHIPPER_PATTERNS: RegExp[] = [
  /\bany rider\b/i,
  /\bneed(?:s|ed)? (?:a |logistics )?rider\b/i,
  /\blooking for (?:a )?rider\b/i,
  /\bwho does\b/i,
  /\bwho can (?:deliver|help)\b/i,
  /\bi (?:need|want) (?:a )?(?:rider|delivery|courier)\b/i,
  /\babeg who\b/i,
  /\bplease\s+dm\b/i,
  /\bdm\s+(?:with\s+)?price\b/i,
  /\bneed\s+logistics\s+rider\b/i,
  /\bcan we know you\b/i,
  /\bnot yet registered\b/i,
  /\bcome to my dm\b/i,
]

/** Classic “Origin to Destination” job posts (no company pitch). */
const ROUTE_PATTERN =
  /\b[\w./'-]{2,40}\s+to\s+[\w./'-]{2,40}\b/i

/** Display-name hints that this is a logistics / courier brand, not a one-off shipper. */
const FLEET_NAME_PATTERN =
  /\b(logistics|logistic|express|courier|dispatch|fleet|riders?|delivery\s*services?|cargo|haulage)\b/i

/** Group staff — never outreach targets when avoid-admins style rules apply. */
const MANAGEMENT_NAME_PATTERN =
  /\b(management|admin|administrator|group\s*admin|moderator|owner|official|support\s*desk)\b/i

/** Welcome / onboarding posts from room staff (not leads). */
const STAFF_WELCOME_PATTERN =
  /\b(welcome to|to start receiving|follow these steps|install app|onboard\b|vehicle docs|message support|need help\??)\b/i

export function looksLikeGroupManagement(name: string, handle?: string): boolean {
  const blob = `${name}\n${handle ?? ''}`.trim()
  if (!blob) return false
  return MANAGEMENT_NAME_PATTERN.test(blob)
}

export function looksLikeLogisticsBrandName(name: string): boolean {
  return FLEET_NAME_PATTERN.test(name.trim())
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

/**
 * Group staff / owner helpers posting welcome + onboarding for THIS room
 * (e.g. “Welcome to Gofernets… Install App… Message support”).
 */
export function looksLikeGroupStaffContent(
  texts: string[],
  options?: { groupName?: string },
): boolean {
  const blob = texts.filter(Boolean).join('\n').trim()
  if (!blob || !STAFF_WELCOME_PATTERN.test(blob)) return false

  const group = (options?.groupName ?? '').replace(/[™®©]/g, '').trim()
  const tokens = group
    .split(/[\s|_-]+/)
    .map((part) => part.trim())
    .filter((part) => part.length >= 4)
  const mentionsGroup = tokens.some((token) =>
    new RegExp(`\\b${escapeRegExp(token)}\\b`, 'i').test(blob),
  )
  if (mentionsGroup) return true

  // Generic room-staff welcome even when group name is truncated in the snippet.
  return (
    /\bwelcome to\b/i.test(blob) &&
    /\b(install|onboard|vehicle|receiving\s+(?:delivery\s+)?jobs|message support)\b/i.test(blob)
  )
}

export function classifySignalRole(
  texts: string[],
  options?: { name?: string },
): SignalRole {
  const name = (options?.name ?? '').trim()
  const blob = texts.filter(Boolean).join('\n').trim()
  if (!blob && !name) return 'unclear'

  const fleetHits = FLEET_PATTERNS.filter((re) => re.test(blob)).length
  const shipperHits = SHIPPER_PATTERNS.filter((re) => re.test(blob)).length
  const routeHits = ROUTE_PATTERN.test(blob) ? 1 : 0
  const brandName = looksLikeLogisticsBrandName(name)

  // Logistics brand + capacity / multi-stop “send us to…” / hiring riders → fleet.
  if (brandName && (fleetHits >= 1 || (routeHits >= 1 && shipperHits === 0))) {
    return 'fleet'
  }
  if (brandName && fleetHits >= shipperHits && (routeHits >= 1 || fleetHits >= 1)) {
    return 'fleet'
  }

  const seeking = shipperHits >= 1 || (routeHits >= 1 && !brandName)

  // Rider-seek / personal route posts win when they are not a logistics brand.
  if (seeking && shipperHits >= fleetHits && !brandName) return 'shipper'
  if (seeking && fleetHits === 0 && !brandName) return 'shipper'

  // Explicit capacity / company language.
  if (fleetHits >= 1 && fleetHits > shipperHits) return 'fleet'
  if (brandName && fleetHits >= 1) return 'fleet'
  if (shipperHits >= 1 && !brandName) return 'shipper'
  if (shipperHits >= 1 && brandName && shipperHits > fleetHits + 1) return 'shipper'
  if (brandName && routeHits >= 1) return 'fleet'
  return 'unclear'
}

/**
 * Prompt fragment — keep domain-aware but brief-driven.
 * Do not hardcode a single product pitch; follow targeting / learnings for WHAT to offer.
 */
export function signalRoleInstructions(): string {
  return [
    'Signal roles (critical — get this wrong and drafts sound insane):',
    '- fleet: they OFFER delivery capacity or run a courier/logistics brand — “we are available”, “send us to…”, “rider at X”, hiring riders, name contains Logistics/Express/Courier. Pitch ONLY the workspace OFFER from the brief TO them.',
    '- shipper: a person/SME who NEEDS a one-off move — “any rider”, bare personal X→Y. Usually NOT a software ICP. If the brief/ICP is fleet or ops tooling: cant-reach-yet / do NOT add to Mind. NEVER invent “I will connect you with a courier/fleet” unless that exact offer is in the brief or learnings.',
    '- A display name with Logistics / Express / Courier is a STRONG fleet hint. Do NOT label them shipper just because they posted a route.',
    '- Group Management / Admin / Official names: exclude.',
    '- Room staff / owner helpers: welcome + onboarding posts that name THIS group (Install App, vehicle docs, Message support) → exclude / blacklist — never outreach.',
    '- Bare “logistics” inside a job-seek sentence (“need logistics rider”) without a brand name ≠ fleet.',
    '- If role is unclear, soft-qualify or wait — do not invent offers.',
    '- Always follow Operator learnings + Targeting Brief for the actual pitch; roles only decide WHO they are.',
  ].join('\n')
}

export function draftAngleForRole(role: SignalRole): string {
  if (role === 'fleet' || role === 'provider') {
    return 'They look like a capacity/ops company. Pitch only what the brief offers them — never invent a fulfillment offer for them.'
  }
  if (role === 'shipper' || role === 'requester') {
    return 'They need help with a one-off request. If this workspace sells to operators/providers, skip outreach (not ICP). Never invent an intro offer that is not in the brief.'
  }
  return 'Not sure yet — wait for a clearer signal; do not invent an offer.'
}

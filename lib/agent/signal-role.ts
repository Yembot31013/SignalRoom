/**
 * Classify logistics-group speakers so we don't call every A→B poster a fleet.
 * - fleet: offering capacity / running a courier business
 * - shipper: asking for a rider or posting origin→destination jobs
 * - unclear: not enough signal
 */

export type SignalRole = 'fleet' | 'shipper' | 'unclear'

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
]

/** Classic “Origin to Destination” job posts (no company pitch). */
const ROUTE_PATTERN =
  /\b[\w./'-]{2,40}\s+to\s+[\w./'-]{2,40}\b/i

export function classifySignalRole(texts: string[]): SignalRole {
  const blob = texts.filter(Boolean).join('\n').trim()
  if (!blob) return 'unclear'

  const fleetHits = FLEET_PATTERNS.filter((re) => re.test(blob)).length
  const shipperHits = SHIPPER_PATTERNS.filter((re) => re.test(blob)).length
  const routeHits = ROUTE_PATTERN.test(blob) ? 1 : 0
  const seeking = shipperHits >= 1 || routeHits >= 1

  // Rider-seek / route posts win even if a soft fleet word appeared in the thread.
  if (seeking && shipperHits >= fleetHits) return 'shipper'
  if (seeking && fleetHits === 0) return 'shipper'

  // Explicit capacity / company language only when they are not seeking a mover.
  if (fleetHits >= 1 && fleetHits > shipperHits) return 'fleet'
  if (shipperHits >= 1) return 'shipper'
  return 'unclear'
}

export function signalRoleInstructions(): string {
  return [
    'Signal roles (critical — get this wrong and drafts sound insane):',
    '- fleet: they OFFER delivery capacity (“we are available for jobs”, “our riders”, “we cover Abuja”, named logistics brand pitching capacity). Pitch dispatch/ops software TO them.',
    '- shipper: they NEED a move — “X to Y”, “any rider”, “need logistics rider”, “who does interstate”. They are NOT a software ICP. Never pitch fleet software. Soft angle: help find a reliable courier, or later ask if they got someone and pull that contact.',
    '- Bare “logistics” or “dispatch” in a job post does NOT mean they run a fleet.',
    '- Do NOT treat a bare origin→destination line as proof they run a fleet.',
    '- If seek signals and capacity signals both appear, prefer shipper when they are asking for a rider/route fill.',
    '- If role is unclear, soft-qualify — do not invent fleet ownership or pitch dispatch software.',
  ].join('\n')
}

export function draftAngleForRole(role: SignalRole): string {
  if (role === 'fleet') {
    return 'Fleet/ops angle: cite their capacity posts; pitch smoother dispatch / rider assignment — not “we will deliver for you”.'
  }
  if (role === 'shipper') {
    return 'Shipper angle: cite the route or “need a rider” ask; offer a reliable courier intro — never call them a fleet or pitch fleet software. If following up later: ask if they got someone and whether they can share that contact.'
  }
  return 'Stay light until the role is clear; soft-qualify only — do not invent fleet ownership or pitch dispatch software.'
}

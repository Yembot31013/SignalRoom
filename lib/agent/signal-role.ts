/**
 * Classify logistics-group speakers so we don't call every A→B poster a fleet.
 * - fleet: offering capacity / running a courier business
 * - shipper: asking for a rider or posting origin→destination jobs
 * - unclear: not enough signal
 */

export type SignalRole = 'fleet' | 'shipper' | 'unclear'

const FLEET_PATTERNS: RegExp[] = [
  /\bwe(?:'re| are)\s+available\b/i,
  /\bavailable for (?:your |all )?(?:jobs?|deliveries)\b/i,
  /\b(?:our|my)\s+(?:riders?|fleet|drivers?|logistics)\b/i,
  /\blogistics\b/i,
  /\bwe cover\b/i,
  /\breach out to us\b/i,
  /\bkindly reach out\b/i,
  /\bdispatch\b/i,
  /\bfleet\b/i,
]

const SHIPPER_PATTERNS: RegExp[] = [
  /\bany rider\b/i,
  /\bneed(?:s|ed)? a rider\b/i,
  /\blooking for (?:a )?rider\b/i,
  /\bwho does\b/i,
  /\bwho can (?:deliver|help)\b/i,
  /\bi (?:need|want) (?:a )?(?:rider|delivery|courier)\b/i,
  /\babeg who\b/i,
  /\bplease\s+dm\b/i,
  /\bdm\s+(?:with\s+)?price\b/i,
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

  // Explicit capacity / company language wins over bare routes.
  if (fleetHits >= 1 && fleetHits >= shipperHits) return 'fleet'
  if (shipperHits >= 1) return 'shipper'
  // Bare A→B posts are shippers looking for a mover — not fleet operators.
  if (routeHits >= 1 && fleetHits === 0) return 'shipper'
  return 'unclear'
}

export function signalRoleInstructions(): string {
  return [
    'Signal roles (critical — get this wrong and drafts sound insane):',
    '- fleet: they OFFER delivery capacity (“we are available for jobs”, named logistics brand, “our riders”, “we cover Abuja”). Pitch dispatch/ops software TO them.',
    '- shipper: they NEED a move — “X to Y”, “any rider”, “who does interstate”, “need a rider”. They are NOT a fleet. Pitch reliable courier help / warm intro angle, never “manage your fleet”.',
    '- Do NOT treat a bare origin→destination line as proof they run a fleet.',
    '- If both appear, prefer the dominant pattern; say the role in aiMindThought and match proposedDraft to that role.',
  ].join('\n')
}

export function draftAngleForRole(role: SignalRole): string {
  if (role === 'fleet') {
    return 'Fleet/ops angle: cite their capacity posts; pitch smoother dispatch / rider assignment — not “we will deliver for you”.'
  }
  if (role === 'shipper') {
    return 'Shipper angle: cite the route or “need a rider” ask; offer reliable courier help — never call them a fleet or pitch fleet software.'
  }
  return 'Stay light until the role is clear; do not invent fleet ownership.'
}

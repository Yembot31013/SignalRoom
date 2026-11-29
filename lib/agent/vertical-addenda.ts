/**
 * Niche-specific prompt addenda. Logistics/fleet rules are optional —
 * only injected when this workspace's docs/targeting look like that vertical.
 * Multi-niche workspaces must never inherit courier defaults.
 */

import type { ProjectDocs, TargetingScope } from '@/lib/schemas'

const STRONG_LOGISTICS_HINT =
  /\b(fleet|logistics|logistic|courier|rider|riders|haulage|cargo|truck|trucking|last[\s-]?mile|shipper)\b/i
const WEAK_LOGISTICS_HINT =
  /\b(fleet|logistics|logistic|courier|dispatch|rider|riders|delivery|deliveries|transport|haulage|cargo|truck|trucking|last[\s-]?mile|shipper)\b/i

/** Strong signals — industry / category / ICP lists (not free-text one-liners alone). */
function strongLogisticsBlobs(
  docs?: ProjectDocs | null,
  targeting?: TargetingScope | null,
): string[] {
  const blobs: string[] = []
  if (docs) {
    blobs.push(
      docs.company.industry.value,
      docs.positioning.category.value,
      ...docs.icp.industries,
      ...docs.icp.jobsToBeDone,
      ...docs.icp.painTriggers,
    )
  }
  if (targeting) {
    blobs.push(
      ...(targeting.painTriggers?.selected ?? []),
      ...(targeting.positiveCriteria ?? []),
    )
  }
  return blobs.filter((row) => row.trim())
}

/** Weaker free-text — only counts when paired with a strong hit. */
function weakLogisticsBlobs(
  docs?: ProjectDocs | null,
  targeting?: TargetingScope | null,
): string[] {
  const blobs: string[] = []
  if (docs) {
    blobs.push(
      docs.positioning.whoItsFor.value,
      docs.positioning.oneLiner.value,
      docs.product.howItWorks.value,
    )
  }
  if (targeting) {
    blobs.push(targeting.offer ?? '', targeting.customerProblem ?? '', targeting.purpose ?? '')
  }
  return blobs.filter((row) => row.trim())
}

function hitCount(blobs: string[], hint: RegExp): number {
  return blobs.filter((row) => hint.test(row)).length
}

function anyAnchorHit(blobs: string[]): boolean {
  return blobs.some((row) => STRONG_LOGISTICS_HINT.test(row))
}

/**
 * True when Project Docs / targeting clearly point at logistics or fleet ops.
 * Requires either:
 * - at least 2 strong hits, or
 * - 1 strong + at least 1 weak hit, or
 * - at least 3 weak hits that include at least one strong logistics anchor.
 * This keeps generic projects from flipping into logistics mode on thin wording.
 */
export function workspaceLooksLogistics(
  docs?: ProjectDocs | null,
  targeting?: TargetingScope | null,
): boolean {
  const strongBlobs = strongLogisticsBlobs(docs, targeting)
  const weakBlobs = weakLogisticsBlobs(docs, targeting)
  const strong = hitCount(strongBlobs, STRONG_LOGISTICS_HINT)
  const weak = hitCount(weakBlobs, WEAK_LOGISTICS_HINT)
  if (strong >= 2) return true
  if (strong >= 1 && weak >= 1) return true
  return weak >= 3 && anyAnchorHit(weakBlobs)
}

/** Warm-thread / fill-Mind logistics rules — only when workspaceLooksLogistics. */
export function logisticsListenerAddenda(): string {
  return [
    'Fill-the-Mind hunts (logistics / fleet vertical — this workspace):',
    '- Cast a wide net: routes (X to Y), areas, “rider”, “DM”, “available”, “send me”, prices, brand/shop names, interstate, plus purpose/pain chips.',
    '- Wave → read strong speakers → classify fleet vs shipper → Mind only sendable phones with a clear fit. Revisit high-intent not yet on Mind.',
    '- Cap bulk evaluate ~10–15 per turn so you finish with a clear scoreboard, not a stall.',
    '- End with how many are on AI Mind now + optional ```dm for the best new one. Skip admins and export:Name cards.',
    '',
    'Warm threads & referrals (logistics / fleet vertical — this workspace):',
    '- Two ICP shapes: (1) fleet/ops who OFFER capacity, (2) shippers who NEED a move. Never confuse them.',
    '- Bare “X to Y” / “any rider” / “need logistics rider” / “who does deliveries” = shipper. Do NOT pitch fleet software when ICP is fleet/ops tooling — skip Mind / cant-reach. Never invent “I will connect you with a courier” unless that exact offer is in the brief or learnings.',
    '- “We are available for jobs”, named logistics brand, “our riders” = fleet. Draft = this workspace’s brief offer TO them — never copy their delivery pitch as if you are the courier.',
    '- WhatsApp: never put export:Name cards on AI Mind or proposeLead — no sendable phone. Find digits first.',
    '- If we already DMed someone who needed a courier/package moved: check in — did they get anyone yet? If yes, thank them, ask how they source when useful, and take the contact/number.',
    '- When someone is helpful or warm, dig into how they actually operate (fleet sourcing, vendors, partners, who else owns the pain). Thank them when they help.',
    '- If they share a real contact or number: resolveContact → if new, openReferralLead with a natural first-DM draft; if already scheduled/sent/existing, say so and do not duplicate.',
    '- Never invent phone numbers. Never claim a referral thread exists until openReferralLead says so.',
  ].join('\n')
}

/** Generic fill-Mind guidance for any niche (no courier assumptions). */
export function genericFillMindAddenda(): string {
  return [
    'Fill-the-Mind hunts (when they want more leads / “the rest” / after you already found one):',
    '- Don’t stop at a single name. Cast a wide net using THIS listener’s purpose, pains, and ICP language — not generic industry slang from another vertical.',
    '- Wave → read strong speakers → Mind only sendable phones with a clear fit. Revisit high-intent not yet on Mind.',
    '- Cap bulk evaluate ~10–15 per turn so you finish with a clear scoreboard, not a stall.',
    '- End with how many are on AI Mind now + optional ```dm for the best new one. Skip admins and export:Name cards.',
    '',
    'Warm threads & referrals:',
    '- When someone is helpful or warm, dig into how they actually operate and who else owns the pain. Thank them when they help.',
    '- If they share a real contact or number: resolveContact → if new, openReferralLead with a natural first-DM draft; if already scheduled/sent/existing, say so and do not duplicate.',
    '- Never invent phone numbers. Never claim a referral thread exists until openReferralLead says so.',
    '- WhatsApp: never put export:Name cards on AI Mind or proposeLead — no sendable phone. Find digits first.',
    '- Operator chat: use display names/phones — never dump internal member ids (mem_…).',
  ].join('\n')
}

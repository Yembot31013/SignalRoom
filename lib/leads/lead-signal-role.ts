import type { Lead } from '@/lib/schemas'

export type OutreachSignalRole = 'provider' | 'requester' | 'unclear'

const EXACT_ROLE = /^(fleet|shipper|provider|requester|unclear)$/i
const MARKED_ROLE = /(?:^|[·|:])\s*(fleet|shipper|provider|requester|unclear)\b/im
const SHIPPER_REQUEST_HINT =
  /\b(any rider|need (?:a )?(?:rider|dispatch|delivery|courier)|looking for (?:a )?(?:rider|dispatch|delivery|courier)|send (?:a )?(?:rider|dispatch)|from \S+ to \S+|to \S+ from \S+)\b/i

export function normalizeSignalRole(
  value: string | undefined | null,
): OutreachSignalRole | undefined {
  const normalized = (value ?? '').trim().toLowerCase()
  if (normalized === 'provider' || normalized === 'requester' || normalized === 'unclear')
    return normalized
  if (normalized === 'fleet') return 'provider'
  if (normalized === 'shipper') return 'requester'
  return undefined
}

/**
 * Who this lead is for outreach. Stored role wins. Otherwise a labeled
 * direction/reason. We do NOT auto-classify from raw quotes here, because
 * that leaks one niche into unrelated businesses.
 */
export function leadSignalRole(
  lead: Pick<
    Lead,
    | 'signalRole'
    | 'reasons'
    | 'outreachDirection'
    | 'strategyNotes'
  >,
): OutreachSignalRole | undefined {
  const stored = normalizeSignalRole(lead.signalRole)
  if (stored) return stored

  const token = lead.reasons.map((row) => row.trim()).find((row) => EXACT_ROLE.test(row))
  const fromToken = normalizeSignalRole(token)
  if (fromToken) return fromToken

  const labeled = [lead.outreachDirection, lead.strategyNotes, ...lead.reasons]
    .filter((row): row is string => Boolean(row?.trim()))
    .join('\n')
  const fromMark = normalizeSignalRole(labeled.match(MARKED_ROLE)?.[1])
  if (fromMark && fromMark !== 'unclear') return fromMark

  return undefined
}

/** Heuristic quiet bump that is selling a clip instead of asking for a contact. */
export function followUpOffersPitch(body: string): boolean {
  return /\bpitch video\b|\bshort clip\b|\bone-pager\b|\bhow[- ]it[- ]works\b|\[video\b/i.test(
    body,
  )
}

/**
 * Safety-only signal: obvious service-request phrasing means we should avoid
 * product pitch/video follow-ups even if role labeling is missing.
 */
export function looksLikeShipperRequest(
  lead: Pick<Lead, 'signalQuote' | 'signalContext' | 'outreachDirection' | 'preview'>,
): boolean {
  const blob = [lead.signalQuote, lead.signalContext, lead.outreachDirection, lead.preview]
    .filter((row): row is string => Boolean(row?.trim()))
    .join('\n')
  if (!blob) return false
  return SHIPPER_REQUEST_HINT.test(blob)
}

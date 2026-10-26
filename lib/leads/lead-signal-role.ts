import { classifySignalRole, type SignalRole } from '@/lib/agent/signal-role'
import type { Lead } from '@/lib/schemas'

const EXACT_ROLE = /^(fleet|shipper|unclear)$/i
const MARKED_ROLE = /(?:^|[·|:])\s*(fleet|shipper|unclear)\b/im

export function normalizeSignalRole(value: string | undefined | null): SignalRole | undefined {
  const normalized = (value ?? '').trim().toLowerCase()
  if (normalized === 'fleet' || normalized === 'shipper' || normalized === 'unclear') {
    return normalized
  }
  return undefined
}

/**
 * Who this lead is for outreach. Stored role wins. Otherwise a labeled
 * direction, then a shipper read of their own group quote (so an old lead
 * still skips the fleet pitch).
 */
export function leadSignalRole(
  lead: Pick<
    Lead,
    | 'signalRole'
    | 'reasons'
    | 'outreachDirection'
    | 'strategyNotes'
    | 'signalQuote'
    | 'signalContext'
    | 'name'
  >,
): SignalRole | undefined {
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

  const classified = classifySignalRole(
    [lead.signalQuote, lead.signalContext].filter((row) => row.trim()),
    { name: lead.name },
  )
  if (classified === 'shipper') return 'shipper'
  return undefined
}

/** Heuristic quiet bump that is selling a clip instead of asking for a contact. */
export function followUpOffersPitch(body: string): boolean {
  return /\bpitch video\b|\bshort clip\b|\bone-pager\b|\bhow[- ]it[- ]works\b|\[video\b/i.test(
    body,
  )
}

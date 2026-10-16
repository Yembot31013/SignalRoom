import { inboxThreadLabel } from '@/lib/channels/inbox-status'
import type { InboxFilterTab, Lead, ThreadLabel } from '@/lib/schemas'

/**
 * Pipeline tabs (Explee-style lane) come from message state via inboxStatus.
 * Semantic labels are operator/AI tags that can sit ON TOP of any lane.
 */
export const PIPELINE_LABELS = ['Needs reply', 'Got reply', 'Sent'] as const satisfies readonly ThreadLabel[]

export const SEMANTIC_LABELS = [
  'Hot',
  'Interested',
  'Not interested',
  'Out of office',
  'Wrong number',
  'Demo Booked',
  'Reply scheduled',
] as const satisfies readonly ThreadLabel[]

const PIPELINE_SET = new Set<string>(PIPELINE_LABELS)
const SEMANTIC_SET = new Set<string>(SEMANTIC_LABELS)

export function isSemanticThreadLabel(label: string | null | undefined): boolean {
  return Boolean(label && SEMANTIC_SET.has(label))
}

export function isPipelineThreadLabel(label: string | null | undefined): boolean {
  return Boolean(label && PIPELINE_SET.has(label))
}

/** Fixed set the AI must reuse — never invent free-form statuses. */
export function fixedThreadLabelCatalog(): string {
  return SEMANTIC_LABELS.join(', ')
}

/**
 * What to show on the thread pill:
 * semantic label when set, Send failed when set, otherwise the lane from inboxStatus.
 */
export function displayThreadLabel(
  lead: Pick<Lead, 'threadLabel' | 'inboxStatus'>,
): ThreadLabel {
  if (lead.threadLabel === 'Send failed') return 'Send failed'
  if (isSemanticThreadLabel(lead.threadLabel)) return lead.threadLabel
  return inboxThreadLabel((lead.inboxStatus ?? 'needs-reply') as InboxFilterTab)
}

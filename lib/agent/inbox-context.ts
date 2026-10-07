import type { Lead } from '@/lib/schemas'

/** Context block the inbox agent (or UI) should load for a lead thread. */
export function buildInboxThreadContext(lead: Lead): string {
  const lines = [
    `Lead: ${lead.name} (${lead.handle || lead.phone})`,
    `Listener: ${lead.listenerName}`,
    `Inbox status: ${lead.inboxStatus}`,
    `Approval: ${lead.leadApproval ?? 'pending'}`,
    lead.outreachDirection ? `Outreach direction: ${lead.outreachDirection}` : '',
    lead.strategyNotes?.trim()
      ? `Strategy notes from listener agent:\n${lead.strategyNotes.trim()}`
      : 'Strategy notes: (none yet)',
    lead.signalQuote ? `Signal quote: ${lead.signalQuote}` : '',
    lead.currentDraft ? `Current draft: ${lead.currentDraft}` : '',
  ]
  return lines.filter(Boolean).join('\n')
}

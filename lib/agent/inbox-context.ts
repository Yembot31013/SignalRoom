import { outreachVoiceInstructions } from '@/lib/agent/outreach-voice'
import type { Lead, ProjectDocs } from '@/lib/schemas'

/** Context block the inbox agent (or UI) should load for a lead thread. */
export function buildInboxThreadContext(
  lead: Lead,
  options?: { docs?: ProjectDocs | null; channel?: 'whatsapp' | 'telegram' },
): string {
  const docs = options?.docs
  const booking = docs?.commercial?.calendarLink?.value?.trim() || ''
  const firstDm = docs?.playbook?.firstDmApproach?.value?.trim() || ''
  const handoff = docs?.playbook?.handoffWhen?.value?.trim() || ''
  const doSay = docs?.voice?.doSay?.length ? docs.voice.doSay.join('; ') : ''
  const neverSay = docs?.voice?.dontSay?.length ? docs.voice.dontSay.join('; ') : ''

  const lines = [
    `Lead: ${lead.name} (${lead.handle || lead.phone})`,
    lead.role || lead.company
      ? `Role / company: ${[lead.role, lead.company].filter(Boolean).join(' · ')}`
      : '',
    `Listener: ${lead.listenerName}`,
    `Channel: ${lead.channel}`,
    `Inbox status: ${lead.inboxStatus}`,
    `Thread label: ${lead.threadLabel}${lead.flaggedAsHot ? ' (Hot)' : ''}`,
    `Approval: ${lead.leadApproval ?? 'pending'}`,
    lead.outreachDirection ? `Outreach direction: ${lead.outreachDirection}` : '',
    lead.strategyNotes?.trim()
      ? `Strategy notes from listener agent:\n${lead.strategyNotes.trim()}`
      : 'Strategy notes: (none yet)',
    lead.signalQuote ? `Signal quote: ${lead.signalQuote}` : '',
    lead.currentDraft ? `Current draft: ${lead.currentDraft}` : '',
    '',
    outreachVoiceInstructions(options?.channel ?? lead.channel),
    '',
    'Explee-energy for THIS thread (replies you draft for the operator):',
    '- Keep it short, clean, human. Soft CTA. No walls of text.',
    '- Match the thread label: Hot → answer + share ideas/details, booking only if they want next step; Out of office → light ack, no hard push; Not interested → graceful close, do not keep pitching; Needs reply → help the operator respond.',
    '- Interest language ("share more", "pricing", "interested") → treat as Hot energy even if label lags.',
    '- Quiet follow-ups: re-anchor the same pain; invite a yes or a clear no — still no calendar until interest.',
    '',
    'Cadence for this thread:',
    '- First DM is approved → durable Vercel Workflow sleeps until the local send window → delivers.',
    '- Same workflow then waits quietFollowUpDays (default 5) and sends up to maxFollowUps (default 2). Cancelled automatically if they reply first.',
    '- If they engage: answer helpfully, then offer booking/calendar only when fit is clear.',
    booking
      ? `- Booking link (only after interest): ${booking}`
      : '- No booking link in brief — ask a clarifying question instead of inventing a URL.',
    firstDm ? `Playbook First DM: ${firstDm}` : '',
    handoff ? `Handoff when: ${handoff}` : '',
    doSay ? `Do say: ${doSay}` : '',
    neverSay ? `Never say: ${neverSay}` : '',
  ]
  return lines.filter(Boolean).join('\n')
}

import { createId } from '@/lib/ids'
import { preferHumanDisplayName } from '@/lib/channels/display-handle'
import { decideMaterialGroupSignal } from '@/lib/channels/material-group-signal'
import { syncLeadContactFromMember } from '@/lib/leads/sync-lead-contact'
import { logger } from '@/lib/logger'
import { getLead, saveLead } from '@/lib/repos'
import { nowIso, type GroupMember, type Lead } from '@/lib/schemas'

const SCOPE = 'webhook.refresh-inbox-from-group'

export type RefreshInboxFromGroupResult = {
  updated: boolean
  leadId?: string
  skipped?: string
  action?: 'ignore' | 'keep' | 'reconsider'
}

/**
 * When someone we already outreached posts again in the group: only touch inbox
 * context when the post is material — never force a rewrite on every “ok/dm”.
 */
export async function refreshInboxFromGroupActivity(
  member: GroupMember,
): Promise<RefreshInboxFromGroupResult> {
  const leadId = member.inboxLeadId?.trim()
  if (!leadId) {
    return { updated: false, skipped: 'no_inbox_lead' }
  }

  const lead = await getLead(leadId)
  if (!lead) {
    return { updated: false, leadId, skipped: 'lead_missing' }
  }

  const quote = (member.lastSnippet || member.messages.at(-1)?.text || '').trim().slice(0, 280)
  if (!quote) {
    return { updated: false, leadId, skipped: 'empty_signal' }
  }

  const decision = decideMaterialGroupSignal({
    latestText: quote,
    priorSnippet: lead.signalQuote,
    priorSignalQuote: lead.signalQuote,
    hasPriorJudgment: Boolean(lead.signalQuote?.trim() || lead.strategyNotes?.trim()),
    memberName: member.name,
  })

  const { lead: contactSynced } = await syncLeadContactFromMember(lead, member)
  const named = maybeUpgradeLeadName(contactSynced, member)
  const nameOnlyUpgrade = named !== contactSynced

  if (decision.action === 'ignore') {
    if (nameOnlyUpgrade) {
      await saveLead(named)
      return { updated: true, leadId, action: 'ignore' }
    }
    return { updated: false, leadId, skipped: decision.reason, action: 'ignore' }
  }

  const stamp = nowIso()

  if (decision.action === 'keep') {
    // Quiet crumb for the inbox agent later — no strategy rewrite, no signal overwrite.
    const next: Lead = {
      ...named,
      notes: [
        ...named.notes,
        {
          id: createId('note'),
          author: 'system',
          text: `Group crumb (kept): “${quote.slice(0, 160)}”. Useful later — not enough to change the thread angle yet.`,
          time: stamp,
        },
      ].slice(-40),
    }
    await saveLead(next)
    logger.debug(SCOPE, 'kept group crumb for later', {
      leadId,
      memberId: member.id,
      reason: decision.reason,
    })
    return { updated: true, leadId, action: 'keep' }
  }

  // reconsider — new information that should change inbox angle/context
  const strategyLine = `Group signal update — latest: “${quote.slice(0, 140)}”`
  const priorStrategy = named.strategyNotes?.trim() || ''
  const nextStrategy = priorStrategy
    ? `${priorStrategy}\n\n[${stamp}] ${strategyLine}`
    : `[${stamp}] ${strategyLine}`

  const next: Lead = {
    ...named,
    signalQuote: quote,
    signalContext: [
      named.signalContext?.trim(),
      `Recent group: ${quote.slice(0, 160)}`,
    ]
      .filter(Boolean)
      .join(' · ')
      .slice(0, 600),
    strategyNotes: nextStrategy.slice(0, 4000),
    notes: [
      ...named.notes,
      {
        id: createId('note'),
        author: 'system',
        text: `Group activity changed the picture: “${quote.slice(0, 180)}”. Inbox agent should factor this into tone/angle — not a 1:1 reply.`,
        time: stamp,
      },
    ].slice(-40),
  }

  await saveLead(next)
  logger.info(SCOPE, 'reconsidered inbox context from group post', {
    leadId,
    memberId: member.id,
    reason: decision.reason,
    quotePreview: quote.slice(0, 80),
  })
  return { updated: true, leadId, action: 'reconsider' }
}

function maybeUpgradeLeadName(lead: Lead, member: GroupMember): Lead {
  const nextName = preferHumanDisplayName(lead.name, member.name)
  if (!nextName || nextName === lead.name) return lead
  return { ...lead, name: nextName }
}

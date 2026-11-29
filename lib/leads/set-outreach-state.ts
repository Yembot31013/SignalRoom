import { createId } from '@/lib/ids'
import { getLead, saveLead } from '@/lib/repos'
import { cancelQueuedSendsForLead } from '@/lib/schedule/cancel-send'
import { cancelPendingQuietFollowUpsForLead } from '@/lib/schedule/cancel-quiet-followups'
import { nowIso, type Lead, type ThreadLabel } from '@/lib/schemas'

export type OutreachStateAction = 'pause' | 'resume' | 'mark_closed' | 'mark_wrong_number'

export type SetOutreachStateResult = {
  ok: boolean
  action: OutreachStateAction
  lead?: Lead
  cancelledSends: number
  note: string
}

/**
 * Operator/agent control for stopping or resuming outreach on one thread.
 * This does NOT close WhatsApp/Telegram — it stops our system from drafting/sending.
 */
export async function setLeadOutreachState(input: {
  leadId: string
  workspaceId: string
  action: OutreachStateAction
  reason?: string
}): Promise<SetOutreachStateResult> {
  const lead = await getLead(input.leadId)
  if (!lead || lead.workspaceId !== input.workspaceId) {
    return {
      ok: false,
      action: input.action,
      cancelledSends: 0,
      note: 'Lead not found in this workspace.',
    }
  }

  const reason =
    input.reason?.trim() ||
    (input.action === 'pause'
      ? 'Outreach paused'
      : input.action === 'resume'
        ? 'Outreach resumed'
        : input.action === 'mark_wrong_number'
          ? 'Marked wrong number — outreach stopped'
          : 'Marked not interested — outreach stopped')

  if (input.action === 'resume') {
    const next = await saveLead({
      ...lead,
      outreachPaused: false,
      notes: [
        ...lead.notes,
        {
          id: createId('note'),
          author: 'system',
          text: reason,
          time: nowIso(),
        },
      ].slice(-40),
    })
    return {
      ok: true,
      action: input.action,
      lead: next,
      cancelledSends: 0,
      note: 'Outreach resumed. Queued sends are not auto-recreated.',
    }
  }

  const label: ThreadLabel | undefined =
    input.action === 'mark_closed'
      ? 'Not interested'
      : input.action === 'mark_wrong_number'
        ? 'Wrong number'
        : undefined

  const cancelledSends = await cancelQueuedSendsForLead(
    lead,
    input.action === 'pause'
      ? 'Chat paused — queued send stopped'
      : 'Outreach closed — queued send stopped',
  )
  await cancelPendingQuietFollowUpsForLead(lead)

  const next = await saveLead({
    ...lead,
    outreachPaused: true,
    ...(label ? { threadLabel: label } : {}),
    currentDraft: '',
    autoReply: undefined,
    notes: [
      ...lead.notes,
      {
        id: createId('note'),
        author: 'system',
        text: reason,
        time: nowIso(),
      },
    ].slice(-40),
  })

  return {
    ok: true,
    action: input.action,
    lead: next,
    cancelledSends,
    note:
      input.action === 'pause'
        ? `Paused. Cancelled ${cancelledSends} queued send(s). No more auto drafts/sends until resumed.`
        : `Closed as ${label}. Cancelled ${cancelledSends} queued send(s). System will not draft or send on this thread.`,
  }
}

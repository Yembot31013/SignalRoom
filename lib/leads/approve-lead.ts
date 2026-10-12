import { waSendableHandle } from '@/lib/channels/sendable-handle'
import { AppError } from '@/lib/errors'
import { createId } from '@/lib/ids'
import { requireWorkspaceSchedule } from '@/lib/repos/schedule-repo'
import { saveScheduledSend } from '@/lib/repos/send-repo'
import { getMember, saveLead, saveMember } from '@/lib/repos'
import { nextSendSlot } from '@/lib/schedule/next-slot'
import { urgencyForPurpose } from '@/lib/schedule/send-urgency'
import { startOutreachWorkflow } from '@/lib/schedule/start-outreach-workflow'
import { nowIso, type Lead, type ScheduledSend } from '@/lib/schemas'

export type ApproveLeadDecision = 'approved' | 'skipped'

export type ApproveLeadResult = {
  lead: Lead
  scheduledSend?: ScheduledSend
  workflowRunId?: string
}

export async function applyLeadApproval(input: {
  lead: Lead
  workspaceId: string
  decision: ApproveLeadDecision
  draft?: string
  outreachDirection?: string
  mindNote?: string
  /** Bulk stagger index (0-based) so sends spread inside the window. */
  staggerIndex?: number
}): Promise<ApproveLeadResult> {
  const direction = (input.outreachDirection ?? input.lead.outreachDirection ?? '').trim()
  const draft = (input.draft ?? input.lead.currentDraft ?? '').trim()

  if (input.decision === 'skipped') {
    const next = await saveLead({
      ...input.lead,
      leadApproval: 'skipped',
      ...(direction ? { outreachDirection: direction } : {}),
      ...(draft ? { currentDraft: draft } : {}),
    })
    if (input.lead.memberId) {
      const member = await getMember(input.lead.memberId)
      if (member) {
        await saveMember({
          ...member,
          aiMindThought: member.aiMindThought || 'Operator skipped outreach for now.',
          aiMindCategory: 'cant-reach-yet',
          needsMindReview: false,
          aiMindUpdatedAt: nowIso(),
        })
      }
    }
    return { lead: next }
  }

  if (direction.length < 12) {
    throw new AppError(
      'validation',
      'Add the outreach direction so you know where the first DM will go.',
    )
  }
  if (draft.length < 8) {
    throw new AppError('validation', 'Add the first DM draft before approving.')
  }

  const schedule = await requireWorkspaceSchedule(input.workspaceId)
  const rawTo = input.lead.phone.trim() || input.lead.handle.trim()
  const to =
    input.lead.channel === 'whatsapp' ? waSendableHandle(rawTo) : rawTo.trim() || null
  if (!to) {
    throw new AppError(
      'validation',
      'This lead has no valid WhatsApp number to send to. Fix the phone/handle before approving.',
    )
  }
  const staggerMs =
    (input.staggerIndex ?? 0) * Math.max(0, schedule.staggerMinutes) * 60_000
  const notBefore = nextSendSlot({
    windows: schedule.windows,
    handle: input.lead.handle,
    phone: input.lead.phone,
    staggerMs,
    urgency: urgencyForPurpose('first-dm'),
  })

  const scheduledSend = await saveScheduledSend({
    id: createId('snd'),
    workspaceId: input.workspaceId,
    listenerId: input.lead.listenerId,
    leadId: input.lead.id,
    ...(input.lead.memberId ? { memberId: input.lead.memberId } : {}),
    channel: input.lead.channel,
    kind: 'direct',
    purpose: 'first-dm',
    to,
    body: draft,
    status: 'queued',
    notBefore,
    reason: 'Approved — durable workflow waiting for local send window',
    createdAt: nowIso(),
  })

  let workflowRunId: string | undefined
  let sendRecord = scheduledSend
  try {
    const started = await startOutreachWorkflow({
      leadId: input.lead.id,
      firstSendId: scheduledSend.id,
    })
    workflowRunId = started.runId
    if (started.send) sendRecord = started.send
  } catch (error) {
    // Keep the queued send — cron safety net can still flush orphans.
    console.error('Failed to start outreach workflow', error)
  }

  // inboxStatus "sent" = approved outbound lane (tab). threadLabel stays
  // "Reply scheduled" until deliverScheduledSend succeeds — never claim delivered here.
  const next = await saveLead({
    ...input.lead,
    leadApproval: 'approved',
    outreachDirection: direction,
    currentDraft: draft,
    inboxStatus: 'sent',
    threadLabel: 'Reply scheduled',
    flaggedAsHot: false,
    preview: draft.slice(0, 180),
    timestamp: nowIso(),
    unread: false,
    // No outbound messages yet — autoReply is the scheduled copy, not a sent bubble.
    messages: input.lead.messages,
    autoReply: {
      scheduledAt: notBefore,
      draft,
    },
    notes: [
      ...input.lead.notes,
      {
        id: createId('note'),
        author: 'system',
        text: workflowRunId
          ? `Queued — first DM will send at ${notBefore} (workflow ${workflowRunId}). Not delivered yet.`
          : `Queued — first DM will send at ${notBefore} (${scheduledSend.id}). Cron safety-net owns delivery if workflow is deferred. Not delivered yet.`,
        time: nowIso(),
      },
    ].slice(-40),
  })

  if (input.lead.memberId) {
    const member = await getMember(input.lead.memberId)
    if (member) {
      await saveMember({
        ...member,
        status: member.status === 'reached-out' ? 'reached-out' : 'evaluating',
        aiMindCategory:
          member.aiMindCategory === 'already-reached' ? 'already-reached' : 'should-reach',
        // Keep the evaluation thought; approval status lives on the lead/schedule.
        ...(input.mindNote ? { aiMindThought: input.mindNote } : {}),
        reasoning: `Approved — first DM scheduled for ${notBefore}. Durable workflow owns delivery + follow-ups.`,
        proposedDraft: draft,
        outreachDirection: direction,
        inboxLeadId: input.lead.id,
        outboundScheduledAt: notBefore,
        inMind: true,
        aiMindUpdatedAt: nowIso(),
        needsMindReview: false,
      })
    }
  }

  return { lead: next, scheduledSend: sendRecord, ...(workflowRunId ? { workflowRunId } : {}) }
}

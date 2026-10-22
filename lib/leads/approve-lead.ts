import { waSendableHandle } from '@/lib/channels/sendable-handle'
import { AppError } from '@/lib/errors'
import { leadOwnsThread } from '@/lib/leads/thread-posture'
import { createId } from '@/lib/ids'
import { syncLeadContactFromMember } from '@/lib/leads/sync-lead-contact'
import { warmTelegramDmPeer } from '@/lib/leads/warm-telegram-dm'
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
  if (leadOwnsThread(input.lead)) {
    throw new AppError(
      'validation',
      'This person is already in an inbox thread. Open that thread instead of sending another first DM.',
    )
  }

  const schedule = await requireWorkspaceSchedule(input.workspaceId)

  // Mind may show a healed member number while the linked lead still has an old LID.
  let lead = input.lead
  if (lead.memberId && lead.channel === 'whatsapp') {
    const member = await getMember(lead.memberId)
    if (member) {
      const synced = await syncLeadContactFromMember(lead, member)
      lead = synced.lead
    }
  }

  const rawTo = lead.phone.trim() || lead.handle.trim()
  const to = lead.channel === 'whatsapp' ? waSendableHandle(rawTo) : rawTo.trim() || null
  if (!to) {
    throw new AppError(
      'validation',
      lead.channel === 'telegram'
        ? 'This lead has no Telegram user id / username to DM. Fix the handle before approving.'
        : 'This lead has no valid WhatsApp number to send to. Fix the phone/handle before approving.',
    )
  }

  // Telegram Mind approve: prefer Mind-captured hash, then light peer prepare.
  // Best-effort — never blocks approve; Inbox Prepare contact remains the recovery path.
  let telegramAccessHash = lead.telegramAccessHash
  if (!telegramAccessHash && lead.memberId && lead.channel === 'telegram') {
    const member = await getMember(lead.memberId)
    if (member?.telegramAccessHash) telegramAccessHash = member.telegramAccessHash
  }
  let peerPrepareNote: string | undefined
  if (lead.channel === 'telegram') {
    if (telegramAccessHash) {
      peerPrepareNote = 'Telegram peer hash ready from Mind/group capture (cold DM identity).'
    }
    try {
      const warm = await warmTelegramDmPeer({
        leadId: lead.id,
        workspaceId: input.workspaceId,
        persist: false,
      })
      if (warm.ready) {
        if (warm.accessHash) telegramAccessHash = warm.accessHash
        peerPrepareNote = 'Telegram peer prepared at approve (light group lookup — cold outreach OK).'
      } else if (!telegramAccessHash) {
        peerPrepareNote = `Telegram peer not ready at approve — ${warm.error ?? 'resolve failed'}. Use Prepare contact in Inbox before Send now if delivery fails.`
      }
    } catch (error) {
      if (!telegramAccessHash) {
        peerPrepareNote = `Telegram peer prepare skipped at approve — ${
          error instanceof Error ? error.message : 'unexpected error'
        }. Use Prepare contact in Inbox if delivery fails.`
      }
    }
  }

  const staggerMs =
    (input.staggerIndex ?? 0) * Math.max(0, schedule.staggerMinutes) * 60_000
  const notBefore = nextSendSlot({
    windows: schedule.windows,
    handle: lead.handle,
    phone: lead.phone,
    staggerMs,
    urgency: urgencyForPurpose('first-dm'),
  })

  const scheduledSend = await saveScheduledSend({
    id: createId('snd'),
    workspaceId: input.workspaceId,
    listenerId: lead.listenerId,
    leadId: lead.id,
    ...(lead.memberId ? { memberId: lead.memberId } : {}),
    channel: lead.channel,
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
      leadId: lead.id,
      firstSendId: scheduledSend.id,
    })
    workflowRunId = started.runId
    if (started.send) sendRecord = started.send
  } catch (error) {
    // Keep the queued send — cron safety net can still flush orphans.
    console.error('Failed to start outreach workflow', error)
  }

  const queueNote = workflowRunId
    ? `Queued — first DM will send at ${notBefore} (workflow ${workflowRunId}). Not delivered yet.`
    : `Queued — first DM will send at ${notBefore} (${scheduledSend.id}). Cron safety-net owns delivery if workflow is deferred. Not delivered yet.`

  // inboxStatus "sent" = approved outbound lane (tab). threadLabel stays
  // "Reply scheduled" until deliverScheduledSend succeeds — never claim delivered here.
  const next = await saveLead({
    ...lead,
    phone: to,
    handle: to,
    leadApproval: 'approved',
    outreachDirection: direction,
    currentDraft: draft,
    inboxStatus: 'sent',
    threadLabel: 'Reply scheduled',
    flaggedAsHot: false,
    preview: draft.slice(0, 180),
    timestamp: nowIso(),
    unread: false,
    ...(telegramAccessHash ? { telegramAccessHash } : {}),
    // No outbound messages yet — autoReply is the scheduled copy, not a sent bubble.
    messages: lead.messages,
    autoReply: {
      scheduledAt: notBefore,
      draft,
    },
    notes: [
      ...lead.notes,
      {
        id: createId('note'),
        author: 'system',
        text: queueNote,
        time: nowIso(),
      },
      ...(peerPrepareNote
        ? [
            {
              id: createId('note'),
              author: 'system' as const,
              text: peerPrepareNote,
              time: nowIso(),
            },
          ]
        : []),
    ].slice(-40),
  })

  if (lead.memberId) {
    const member = await getMember(lead.memberId)
    if (member) {
      await saveMember({
        ...member,
        // Keep high-intent while scheduled — "evaluating" made Mind look stuck mid-review.
        status: member.status === 'reached-out' ? 'reached-out' : 'high-intent',
        aiMindCategory:
          member.aiMindCategory === 'already-reached' ? 'already-reached' : 'should-reach',
        // Keep the evaluation thought; approval status lives on the lead/schedule.
        ...(input.mindNote ? { aiMindThought: input.mindNote } : {}),
        reasoning: `Approved — first DM scheduled for ${notBefore}. Durable workflow owns delivery + follow-ups.`,
        proposedDraft: draft,
        outreachDirection: direction,
        inboxLeadId: lead.id,
        outboundScheduledAt: notBefore,
        inMind: true,
        aiMindUpdatedAt: nowIso(),
        needsMindReview: false,
      })
    }
  }

  return { lead: next, scheduledSend: sendRecord, ...(workflowRunId ? { workflowRunId } : {}) }
}

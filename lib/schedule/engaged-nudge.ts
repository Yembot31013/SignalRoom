import { firstName } from '@/lib/agent/outreach-voice'
import { readConversation } from '@/lib/inbox/conversation-progress'
import { lintOutreachDraft } from '@/lib/agent/safety-lint'
import { toChatPunctuation } from '@/lib/agent/usable-signal-text'
import { leadSignalRole } from '@/lib/leads/lead-signal-role'
import { createId } from '@/lib/ids'
import { getLead, saveLead } from '@/lib/repos'
import { nextSendSlot } from '@/lib/schedule/next-slot'
import { hasPendingOutbound } from '@/lib/schedule/quiet-followups'
import { urgencyForPurpose } from '@/lib/schedule/send-urgency'
import { requireWorkspaceSchedule } from '@/lib/repos/schedule-repo'
import { saveScheduledSend } from '@/lib/repos/send-repo'
import { startOutreachWorkflow } from '@/lib/schedule/start-outreach-workflow'
import { nowIso, type Lead, type ThreadLabel, type ThreadMessage } from '@/lib/schemas'

const OUTBOUND = new Set(['agent', 'me'])

const CLOSED_LABELS = new Set<ThreadLabel>([
  'Not interested',
  'Wrong number',
  'Out of office',
  'Demo Booked',
])

export type EngagedStallSkipReason =
  | 'not_approved'
  | 'not_engaged'
  | 'last_not_ours'
  | 'closed_label'
  | 'max_nudges'
  | 'still_waiting'
  | 'auto_reply_only'
  | 'conversation_loop'

const AUTO_REPLY =
  /\b(thank you for contacting|thanks for contacting|how can we assist|we(?:'re| are) unavailable|leave your message|will respond to you shortly|automatic reply|auto-?reply|out of (?:the )?office)\b/i

const NUDGE_LINE =
  /close this out|leave this here|circling back|found a (?:rider|courier)|sharing their (?:number|contact)/i

export function lastRealMessage(lead: Lead): ThreadMessage | null {
  for (let i = lead.messages.length - 1; i >= 0; i -= 1) {
    const row = lead.messages[i]
    if (!row || row.deletedAt) continue
    if (row.sender === 'system' || row.sender === 'note') continue
    if (!row.text.trim() && !row.mediaUrl) continue
    return row
  }
  return null
}

export function diagnoseEngagedStall(
  lead: Lead,
  opts: {
    daysAfterRead: number
    daysIfUnread: number
    maxNudges: number
    now?: Date
    /** Operator just left a note — skip the wait, still require a stale outbound. */
    ignoreWindow?: boolean
  },
): { ok: true; last: ThreadMessage } | { ok: false; reason: EngagedStallSkipReason } {
  if ((lead.leadApproval ?? 'pending') !== 'approved') {
    return { ok: false, reason: 'not_approved' }
  }
  if (CLOSED_LABELS.has(lead.threadLabel)) {
    return { ok: false, reason: 'closed_label' }
  }
  const inbound = lead.messages.filter((row) => row.sender === 'lead' && !row.deletedAt && row.text.trim())
  if (inbound.length === 0) return { ok: false, reason: 'not_engaged' }
  const humanReply = inbound.some((row) => !AUTO_REPLY.test(row.text))
  if (!humanReply) return { ok: false, reason: 'auto_reply_only' }
  if (readConversation(lead.messages).kind === 'stalled') {
    return { ok: false, reason: 'conversation_loop' }
  }
  const last = lastRealMessage(lead)
  if (!last || !OUTBOUND.has(last.sender)) {
    return { ok: false, reason: 'last_not_ours' }
  }
  const nudgeCount = Math.max(lead.engagedNudgeCount ?? 0, countNudgeMessages(lead))
  if (nudgeCount >= opts.maxNudges) {
    return { ok: false, reason: 'max_nudges' }
  }
  if (!opts.ignoreWindow) {
    const sentAt = Date.parse(last.time)
    const now = (opts.now ?? new Date()).getTime()
    const ageMs = Number.isNaN(sentAt) ? 0 : now - sentAt
    const day = 24 * 60 * 60 * 1000
    const needed =
      last.status === 'read' ? opts.daysAfterRead * day : opts.daysIfUnread * day
    if (ageMs < needed) return { ok: false, reason: 'still_waiting' }
  }
  return { ok: true, last }
}

export function sameTextRecently(
  lead: Lead,
  text: string,
  withinMs: number,
  now = Date.now(),
): boolean {
  const norm = text.replace(/\s+/g, ' ').trim().toLowerCase()
  if (!norm) return false
  return lead.messages.some((row) => {
    if (row.deletedAt) return false
    if (row.sender !== 'agent' && row.sender !== 'me') return false
    if (row.text.replace(/\s+/g, ' ').trim().toLowerCase() !== norm) return false
    const ts = Date.parse(row.time)
    return !Number.isNaN(ts) && now - ts <= withinMs
  })
}

function countNudgeMessages(lead: Lead): number {
  return lead.messages.filter(
    (row) =>
      !row.deletedAt &&
      (row.sender === 'agent' || row.sender === 'me') &&
      NUDGE_LINE.test(row.text),
  ).length
}

/** One short check-in. Never a new pitch, and never the operator's private note. */
export function buildEngagedNudgeDraft(lead: Lead): string {
  const name = firstName(lead.name)
  const who = name === 'there' ? 'Hi,' : `Hi ${name},`
  const line =
    leadSignalRole(lead) === 'requester'
      ? `${who} if a courier already took that, their number is enough. If not, I'll leave it.`
      : `${who} I'll leave this here. Tell me if it's useful, or I'll close it.`
  const draft = toChatPunctuation(line)
  const lint = lintOutreachDraft(draft, 'direct', { maxLength: 450, disallowCalendar: true })
  if (lint.ok) return draft
  return toChatPunctuation(`${who} I'll leave this here.`)
}

export async function queueEngagedNudge(
  lead: Lead,
  opts?: { ignoreWindow?: boolean; reason?: string },
): Promise<{ queued: boolean; reason?: string; lead?: Lead }> {
  if (lead.outreachPaused) return { queued: false, reason: 'paused', lead }
  if (await hasPendingOutbound(lead.id, lead.workspaceId)) {
    return { queued: false, reason: 'pending_outbound', lead }
  }
  const schedule = await requireWorkspaceSchedule(lead.workspaceId)
  const decision = diagnoseEngagedStall(lead, {
    daysAfterRead: schedule.engagedNudgeDaysAfterRead ?? 1,
    daysIfUnread: schedule.engagedNudgeDaysIfUnread ?? 3,
    maxNudges: schedule.maxEngagedNudges ?? 2,
    ignoreWindow: opts?.ignoreWindow,
  })
  if (!decision.ok) return { queued: false, reason: decision.reason, lead }

  const draft = buildEngagedNudgeDraft(lead)
  if (countNudgeMessages(lead) > 0 && sameTextRecently(lead, draft, 6 * 24 * 60 * 60 * 1000)) {
    return { queued: false, reason: 'max_nudges', lead }
  }
  const to = lead.phone.trim() || lead.handle.trim()
  if (!to) return { queued: false, reason: 'no_handle', lead }

  const notBefore = nextSendSlot({
    windows: schedule.windows,
    handle: lead.handle,
    phone: lead.phone,
    urgency: urgencyForPurpose('nudge'),
  })
  const reason =
    opts?.reason ??
    (decision.last.status === 'read'
      ? 'Engaged stall — last message was read with no reply'
      : 'Engaged stall — last message went quiet with no reply')

  const sendId = createId('snd')
  await saveScheduledSend({
    id: sendId,
    workspaceId: lead.workspaceId,
    listenerId: lead.listenerId,
    leadId: lead.id,
    ...(lead.memberId ? { memberId: lead.memberId } : {}),
    channel: lead.channel,
    kind: 'direct',
    purpose: 'nudge',
    to,
    body: draft,
    status: 'queued',
    notBefore,
    reason,
    createdAt: nowIso(),
  })

  const keepLabel = lead.threadLabel === 'Hot' || lead.threadLabel === 'Interested'
  const next = await saveLead({
    ...lead,
    threadLabel: keepLabel ? lead.threadLabel : 'Reply scheduled',
    currentDraft: draft,
    autoReply: { scheduledAt: notBefore, draft },
    notes: [
      ...lead.notes,
      {
        id: createId('note'),
        author: 'system',
        text: `Engaged nudge queued for ${notBefore}. ${reason}`,
        time: nowIso(),
      },
    ].slice(-40),
  })

  try {
    await startOutreachWorkflow({ leadId: lead.id, firstSendId: sendId })
  } catch (error) {
    console.error('Failed to start engaged-nudge workflow; cron will deliver the queued send', error)
  }

  return { queued: true, lead: next }
}

export async function queueEngagedNudgesForWorkspace(
  workspaceId: string,
  limit: number,
): Promise<{ queued: number }> {
  const { listLeads } = await import('@/lib/repos')
  const leads = await listLeads(workspaceId)
  let queued = 0
  for (const lead of leads) {
    if (queued >= limit) break
    const fresh = (await getLead(lead.id)) ?? lead
    const result = await queueEngagedNudge(fresh)
    if (result.queued) queued += 1
  }
  return { queued }
}

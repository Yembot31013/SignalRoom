import { generateText } from 'ai'
import {
  hasAnyAiKey,
  resolveLanguageModel,
  resolveWorkspaceModelId,
} from '@/lib/ai/provider'
import { buildInboxThreadContext } from '@/lib/agent/inbox-context'
import {
  composeHeuristicOutreachDraft,
  outreachVoiceInstructions,
} from '@/lib/agent/outreach-voice'
import { lintOutreachDraft } from '@/lib/agent/safety-lint'
import { toChatPunctuation, usableSignalText } from '@/lib/agent/usable-signal-text'
import { compactLearningsBlock } from '@/lib/agent/learnings-brief'
import { followUpVideoSoftAsset, listReadyProjectVideos } from '@/lib/docs/project-videos'
import { projectBriefCompact } from '@/lib/docs/brief'
import {
  deliveredVideoDescription,
  finalizeSessionReply,
  pitchDeliveryDraft,
  replyShouldAttachPitch,
  replyShouldOfferSession,
  videoAlreadyOnThread,
} from '@/lib/inbox/attach-pitch-reply'
import {
  disclosesAutomation,
  readConversation,
  representativeReply,
  stallCloseDraft,
} from '@/lib/inbox/conversation-progress'
import { loadSelectedSkillBodies } from '@/lib/agent/skills/select'
import { replyWantsBookingLink } from '@/lib/inbox/composer-draft'
import { shouldStopOutreach } from '@/lib/inbox/stop-outreach'
import { fixedThreadLabelCatalog } from '@/lib/inbox/thread-labels'
import { getKv } from '@/lib/kv'
import { scheduleLeadReply } from '@/lib/leads/schedule-reply'
import { getLead, getListener, getTargetingScope, getWorkspace, saveLead } from '@/lib/repos'
import { listWorkspaceSends } from '@/lib/repos/send-repo'
import { cancelQueuedSendsForLead } from '@/lib/schedule/cancel-send'
import { cancelPendingQuietFollowUpsForLead } from '@/lib/schedule/cancel-quiet-followups'
import type { Lead } from '@/lib/schemas'

export type EnsureReplyDraftResult = {
  draft: string
  generated: boolean
  blocked: boolean
  reasons: string[]
  scheduledAt?: string | null
}

/**
 * Persist a reply draft when the operator opens a needs-reply thread, then
 * auto-queue it into the next WhatsApp send window. Reuses currentDraft /
 * scheduled autoReply when already present so we do not regenerate.
 */
export async function ensureLeadReplyDraft(leadId: string): Promise<EnsureReplyDraftResult> {
  let lead = await getLead(leadId)
  if (!lead) {
    return { draft: '', generated: false, blocked: true, reasons: ['Lead not found'] }
  }
  if (lead.outreachPaused) {
    return {
      draft: lead.autoReply?.draft?.trim() || lead.currentDraft.trim(),
      generated: false,
      blocked: false,
      reasons: ['paused'],
      scheduledAt: lead.autoReply?.scheduledAt ?? null,
    }
  }

  if (shouldStopOutreach(lead)) {
    await cancelQueuedSendsForLead(lead, 'Stopped — lead declined or wrong number')
    await cancelPendingQuietFollowUpsForLead(lead)
    const fresh = (await getLead(leadId)) ?? lead
    if (fresh.currentDraft.trim() || fresh.autoReply) {
      await saveLead({ ...fresh, currentDraft: '', autoReply: undefined })
    }
    return {
      draft: '',
      generated: false,
      blocked: false,
      reasons: ['closed'],
      scheduledAt: null,
    }
  }

  // Heal threads where inbound landed but a quiet follow-up ETA (5–6d) was left behind.
  if (lead.inboxStatus === 'needs-reply' && leadHasInboundReply(lead)) {
    const quiet = await cancelPendingQuietFollowUpsForLead(lead)
    if (quiet.cancelled > 0) {
      lead = (await getLead(leadId)) ?? lead
    }
  }

  const scheduled = lead.autoReply?.draft?.trim()
  if (scheduled) {
    // Never reuse a quiet-follow-up schedule once they already replied.
    const pendingManual = await hasPendingManualSend(lead)
    if (lead.inboxStatus === 'needs-reply' && leadHasInboundReply(lead) && !pendingManual) {
      lead = await saveLead({ ...lead, autoReply: undefined })
    } else {
      return {
        draft: scheduled,
        generated: false,
        blocked: false,
        reasons: [],
        scheduledAt: lead.autoReply?.scheduledAt ?? null,
      }
    }
  }

  const existing = lead.currentDraft.trim()
  if (existing) {
    const scheduledAt = await autoScheduleReplyIfNeeded(leadId)
    return {
      draft: existing,
      generated: false,
      blocked: false,
      reasons: [],
      scheduledAt,
    }
  }

  if (lead.inboxStatus !== 'needs-reply') {
    return { draft: '', generated: false, blocked: false, reasons: [] }
  }

  if (!leadHasInboundReply(lead)) {
    return { draft: '', generated: false, blocked: false, reasons: [] }
  }

  const lockKey = `lead-draft-lock:${leadId}`
  const locked = await getKv().set(lockKey, '1', { nx: true, ex: 90 })
  if (!locked) {
    const again = await getLead(leadId)
    return {
      draft: again?.autoReply?.draft?.trim() || again?.currentDraft.trim() || '',
      generated: false,
      blocked: false,
      reasons: [],
      scheduledAt: again?.autoReply?.scheduledAt ?? null,
    }
  }

  const draft = await composeReplyDraft(lead)
  const lint = lintOutreachDraft(draft, 'direct')
  if (!lint.ok || !draft.trim()) {
    return {
      draft: '',
      generated: false,
      blocked: true,
      reasons: lint.ok ? ['Empty draft'] : lint.flags.map((flag) => flag.reason),
    }
  }

  const fresh = (await getLead(leadId)) ?? lead
  // Another request may have filled the draft while we generated.
  if (fresh.currentDraft.trim() || fresh.autoReply?.draft?.trim()) {
    const scheduledAt = await autoScheduleReplyIfNeeded(leadId)
    return {
      draft: fresh.autoReply?.draft?.trim() || fresh.currentDraft.trim(),
      generated: false,
      blocked: false,
      reasons: [],
      scheduledAt,
    }
  }

  await saveLead({ ...fresh, currentDraft: draft })
  const scheduledAt = await autoScheduleReplyIfNeeded(leadId)
  return { draft, generated: true, blocked: false, reasons: [], scheduledAt }
}

/** Queue the draft for the next send window when approved and not already queued. */
async function autoScheduleReplyIfNeeded(leadId: string): Promise<string | null> {
  const lead = await getLead(leadId)
  if (!lead) return null
  if ((lead.leadApproval ?? 'pending') === 'pending') return null
  if (shouldStopOutreach(lead)) return null
  if (lead.inboxStatus !== 'needs-reply') return null
  if (!leadHasInboundReply(lead)) return null

  const draft = (lead.autoReply?.draft || lead.currentDraft || '').trim()
  if (draft.length < 8) return null

  if (lead.autoReply?.scheduledAt && lead.autoReply.draft?.trim()) {
    const pending = await hasPendingManualSend(lead)
    if (pending) return lead.autoReply.scheduledAt
  }

  try {
    const result = await scheduleLeadReply({
      leadId: lead.id,
      workspaceId: lead.workspaceId,
      mode: 'schedule',
      draft,
      source: 'auto',
    })
    return result.scheduledAt
  } catch {
    return lead.autoReply?.scheduledAt ?? null
  }
}

async function hasPendingManualSend(lead: Lead): Promise<boolean> {
  const sends = await listWorkspaceSends(lead.workspaceId)
  return sends.some(
    (row) =>
      row.leadId === lead.id &&
      row.purpose === 'manual' &&
      (row.status === 'queued' || row.status === 'deferred' || row.status === 'sending'),
  )
}

function leadHasInboundReply(lead: Lead): boolean {
  return lead.messages.some((item) => item.sender === 'lead' && !item.deletedAt)
}

/** Build a 1:1 reply draft from the full thread (heuristic + optional LLM). */
export async function composeReplyDraft(lead: Lead): Promise<string> {
  const listener = await getListener(lead.listenerId)
  const workspace = await getWorkspace(lead.workspaceId)
  const targeting = listener?.targetingScopeId
    ? await getTargetingScope(listener.targetingScopeId)
    : null
  const channel = lead.channel === 'telegram' ? 'telegram' : 'whatsapp'
  const bookingLink =
    targeting?.bookingLink?.trim() ||
    workspace?.docs.commercial.calendarLink.value?.trim() ||
    ''
  const offerLine =
    targeting?.offer?.trim() ||
    workspace?.docs.positioning.oneLiner.value?.trim() ||
    workspace?.docs.positioning.solution.value?.trim() ||
    ''
  const doSayAsset = workspace?.docs.voice.doSay.find((line) =>
    /checklist|one-pager|guide|template/i.test(line),
  )
  const videoSoft = workspace ? followUpVideoSoftAsset(workspace.docs) : undefined
  const softAsset = videoSoft || doSayAsset
  const readyVideos = workspace ? listReadyProjectVideos(workspace.docs) : []
  const pitchVideo = readyVideos.find((row) => row.key === 'pitch') ?? readyVideos[0]

  const leadReplies = lead.messages.filter(
    (item) => item.sender === 'lead' && item.text.trim() && !item.deletedAt,
  )
  const lastLeadText =
    leadReplies.at(-1)?.text || lead.preview || lead.signalQuote || 'your note'
  const recentLeadBlob =
    leadReplies
      .slice(-6)
      .map((item) => item.text.trim())
      .join('\n') || lastLeadText
  const pain = usableSignalText(
    lead.outreachDirection || lead.signalContext || lastLeadText,
    lastLeadText,
  )
  const offerSession = replyShouldOfferSession(lead, Boolean(bookingLink))
  const heard = deliveredVideoDescription(lead, workspace?.docs)
  const includeBooking = Boolean(
    bookingLink && (offerSession || replyWantsBookingLink(recentLeadBlob)),
  )
  const orgName = workspace?.docs.company.name.value?.trim() || ''
  const read = readConversation(lead.messages)
  const skillCoach = loadSelectedSkillBodies({
    stage: 'reply',
    conversationKind: read.kind,
    offerSession,
  })
  if (read.kind === 'identity') {
    return representativeReply(lastLeadText, lead.name, orgName)
  }
  if (read.kind === 'stalled') {
    return stallCloseDraft(lead.name)
  }

  const softReply =
    /\b(don'?t understand|do not understand|no longer available|long time ago|wrong (person|chat|number)|what r u up to)\b/i.test(
      recentLeadBlob,
    )
  const softFocus =
    targeting?.customerProblem?.trim() ||
    workspace?.docs.positioning.problem.value?.trim() ||
    'this'
  const softAsk = softAsset
    ? `What are you focused on with ${clampSoftFocus(softFocus)} these days? I can send ${softAsset} if useful — no pressure.`
    : `What are you focused on with ${clampSoftFocus(softFocus)} these days? Happy to share a short idea if useful — no pressure.`
  let draft = softReply
    ? ['Sorry about the confusion — thanks for clarifying.', '', softAsk].join('\n')
    : composeHeuristicOutreachDraft({
        memberName: lead.name,
        pain,
        signalQuote: lastLeadText,
        company: lead.company || undefined,
        role: lead.role || undefined,
        stage: 'reply',
        offerLine,
        includeBooking,
        ...(softAsset ? { softAsset } : {}),
        ...(bookingLink ? { bookingLink } : {}),
      })

  if (hasAnyAiKey() && workspace) {
    try {
      const modelId = resolveWorkspaceModelId({ workspace, listener })
      const learnings = await compactLearningsBlock({
        workspaceId: lead.workspaceId,
        listenerId: lead.listenerId,
      })
      const threadContext = buildInboxThreadContext(lead, {
        docs: workspace.docs,
        channel,
        learningsBlock: learnings,
      })
      const { text } = await generateText({
        model: resolveLanguageModel(modelId),
        instructions: [
          outreachVoiceInstructions(channel, {
            docs: workspace.docs,
            stage: 'reply',
            ...(videoAlreadyOnThread(lead) ? { videoDelivered: true } : {}),
          }),
          'Return ONLY the message body the operator would send 1:1. No quotes, no markdown fences, no commentary.',
          'This is a REPLY in an ongoing 1:1. Ground ONLY on their latest messages + the thread context + the brief.',
          'Convert interest like an expert peer: acknowledge → give a concrete next step → soft ask. Do not race to book a meeting.',
          'If they are confused, say the advert is gone/old, or push back: acknowledge, clarify briefly, do NOT push a calendar link or keep pitching the stale angle.',
          'If they declined or said wrong number: do not write a sales pitch.',
          skillCoach ? `Craft skills for this turn:\n${skillCoach}` : '',
          offerSession
            ? [
                `The pitch video is already on the thread. Do not use [Video] and do not offer another video.`,
                heard
                  ? `What the clip already said (answer from this, do not paste the script): ${heard.slice(0, 4000)}`
                  : '',
                `If the clip left the full details for later, do not tell them the clip already explained how it works.`,
                `Answer their latest message in one or two lines from that note, then include this booking link once so they can book a session and ask questions: ${bookingLink}`,
              ]
                .filter(Boolean)
                .join(' ')
            : pitchVideo && replyShouldAttachPitch(lead, true)
              ? 'They already replied and the pitch video has not been sent. The message MUST start with [Video] and one short caption so the file is attached. Do not ask if they want the video. Do not say "would that be helpful" or "would you like me to send it".'
              : videoAlreadyOnThread(lead)
                ? 'The pitch video is already on the thread. Do not use [Video] and do not offer another video. Answer in text.'
                : pitchVideo
                  ? `Pitch/outreach video ready (${pitchVideo.title}). On a first touch you may mention it. If it is not on the thread yet and they have replied, deliver it with [Video] plus a caption — do not ask permission again.`
                  : '',
          offerSession
            ? ''
            : includeBooking
              ? `They clearly asked for a call/meeting — you MAY include this booking link once: ${bookingLink}`
              : bookingLink
                ? `Booking link exists but they have NOT clearly asked for a call/meeting yet — do NOT include ${bookingLink} or any calendar URL. Offer the video or one concrete idea instead.`
                : 'Do not invent a calendar/booking link.',
          `Thread labels are a fixed catalog — reuse only: ${fixedThreadLabelCatalog()}. Never invent a new status name.`,
          'Honor Operator learnings when they conflict with the brief.',
        ]
          .filter(Boolean)
          .join('\n'),
        prompt: [
          threadContext,
          projectBriefCompact(workspace.docs),
          targeting?.customerProblem
            ? `Listener problem focus: ${targeting.customerProblem}`
            : '',
          `Their recent replies (newest last):\n${recentLeadBlob}`,
          `Their latest reply: ${lastLeadText}`,
          `Angle / pain: ${pain}`,
          'Use Internal notes for angle/facts only — never paste them into the outbound message.',
        ]
          .filter(Boolean)
          .join('\n'),
      })
      const cleaned = toChatPunctuation(text.trim())
      if (cleaned.length >= 12 && cleaned.length <= 450 && !disclosesAutomation(cleaned)) {
        draft = cleaned
      }
    } catch {
      // keep heuristic
    }
  }

  if (offerSession && bookingLink) {
    draft = finalizeSessionReply(draft, lead.name, bookingLink, heard)
  } else if (!softReply && replyShouldAttachPitch(lead, Boolean(pitchVideo))) {
    draft = pitchDeliveryDraft(lead.name)
  }

  // Hard guard — never leak calendar when the reply was not a booking ask.
  if (!includeBooking && bookingLink) {
    draft = draft
      .split('\n')
      .filter((line) => !line.includes(bookingLink) && !/calendar\.app\.google|calendly\.com/i.test(line))
      .join('\n')
      .trim()
  }

  return draft
}

/** Soft-reply focus phrase — niche-neutral when brief is thin. */
function clampSoftFocus(value: string): string {
  const cleaned = value.replace(/\s+/g, ' ').trim()
  if (!cleaned || /^this$/i.test(cleaned)) return 'this'
  if (cleaned.length <= 48) return cleaned
  const sliced = cleaned.slice(0, 48).trim()
  const lastSpace = sliced.lastIndexOf(' ')
  return lastSpace > 20 ? sliced.slice(0, lastSpace).trim() : sliced
}

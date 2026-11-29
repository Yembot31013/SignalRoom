import { outreachVoiceInstructions } from '@/lib/agent/outreach-voice'
import { readConversation } from '@/lib/inbox/conversation-progress'
import { deliveredVideoDescription, videoAlreadyOnThread } from '@/lib/inbox/attach-pitch-reply'
import { projectVideosBriefLines } from '@/lib/docs/project-videos'
import { leadSignalRole, looksLikeShipperRequest } from '@/lib/leads/lead-signal-role'
import { displayThreadLabel, fixedThreadLabelCatalog } from '@/lib/inbox/thread-labels'
import type { Lead, ProjectDocs } from '@/lib/schemas'

/** Context block for inbox reply drafting (compose/schedule) on a lead thread. */
export function buildInboxThreadContext(
  lead: Lead,
  options?: {
    docs?: ProjectDocs | null
    channel?: 'whatsapp' | 'telegram'
    /** Compact operator learnings block (from compactLearningsBlock). */
    learningsBlock?: string | null
  },
): string {
  const docs = options?.docs
  const signalRole = leadSignalRole(lead)
  const requester = signalRole === 'requester' || looksLikeShipperRequest(lead)
  const booking = docs?.commercial?.calendarLink?.value?.trim() || ''
  const firstDm = docs?.playbook?.firstDmApproach?.value?.trim() || ''
  const handoff = docs?.playbook?.handoffWhen?.value?.trim() || ''
  const doSay = docs?.voice?.doSay?.length ? docs.voice.doSay.join('; ') : ''
  const neverSay = docs?.voice?.dontSay?.length ? docs.voice.dontSay.join('; ') : ''
  const videoLines = docs && !requester ? projectVideosBriefLines(docs) : []
  const read = readConversation(lead.messages)
  const videoDelivered = videoAlreadyOnThread(lead) && !requester
  const heard = videoDelivered ? deliveredVideoDescription(lead, docs) : ''

  const lines = [
    options?.learningsBlock?.trim() || '',
    `Lead: ${lead.name} (${lead.handle || lead.phone})`,
    lead.role || lead.company
      ? `Role / company: ${[lead.role, lead.company].filter(Boolean).join(' · ')}`
      : '',
    `Listener: ${lead.listenerName}`,
    `Channel: ${lead.channel}`,
    `Inbox lane (from messages): ${lead.inboxStatus}`,
    `Thread label: ${displayThreadLabel(lead)}${lead.flaggedAsHot ? ' (Hot)' : ''}`,
    `Approval: ${lead.leadApproval ?? 'pending'}`,
    lead.outreachDirection ? `Outreach direction: ${lead.outreachDirection}` : '',
    lead.strategyNotes?.trim()
      ? `Strategy notes from listener agent:\n${lead.strategyNotes.trim()}`
      : 'Strategy notes: (none yet)',
    formatOperatorNotes(lead),
    lead.signalQuote ? `Signal quote: ${lead.signalQuote}` : '',
    lead.currentDraft ? `Current draft: ${lead.currentDraft}` : '',
    formatDeletedMessages(lead),
    '',
    outreachVoiceInstructions(options?.channel ?? lead.channel, {
      docs: options?.docs,
      stage: 'reply',
      ...(signalRole ? { signalRole } : {}),
      ...(videoDelivered ? { videoDelivered: true } : {}),
    }),
    '',
    'Reply rules for THIS thread (drafts the operator may send):',
    '- Keep every reply short, clean, and chat-native. One soft CTA max. No walls of text.',
    `- Labels are a FIXED catalog — reuse only: ${fixedThreadLabelCatalog()}. Never invent a new status name.`,
    '- Inbox lane (needs-reply / got-reply / sent) is separate from the semantic label — both can apply at once (e.g. Hot while still in needs-reply).',
    '- Match the current semantic label:',
    '  • Hot: answer their question, share concrete ideas or details; booking link only if they ask for a next step or call.',
    '  • Interested: same posture as Hot, slightly softer; still share concrete ideas and one soft CTA.',
    '  • Out of office: brief acknowledgment only; do not pitch or push a follow-up ask.',
    '  • Not interested: graceful close; do not keep selling.',
    '  • Wrong number: acknowledge and stop pitching this contact.',
    '  • Needs-reply lane with no semantic label: help the operator respond clearly to what they said.',
    '  • Sent lane: do not invent a reply unless the operator asks for a quiet follow-up draft.',
    '- Honor operator Internal notes above — they are team-only guidance for angle, tone, and facts. Never paste them into the outbound draft.',
    '- If their latest message shows interest ("share more", "pricing", "interested", "tell me more") treat it as Hot even if the label has not updated yet.',
    requester
      ? '- Quiet follow-up: ask if they got a rider yet and, if yes, that person\'s number. Do not offer a pitch video, one-pager, or calendar.'
      : '- Quiet follow-up drafts: re-anchor the same pain in 2–3 lines; invite a yes or a clear no; no calendar until they show interest. If an outreach video is ready, offer that short clip as a soft nudge (more reason not to ignore) — still no calendar.',
    '- When they share how they operate (vendors, partners, sourcing) or drop a contact/number: thank them, ask one sharp follow-up if useful — never invent a number or open a duplicate if they are already scheduled/sent. Use resolveContact / openReferralLead when a real new contact appears.',
    '',
    'Cadence for this thread:',
    '- First DM is approved → durable Vercel Workflow sleeps until the local send window → delivers.',
    '- Same workflow then waits quietFollowUpDays (default 5) and sends up to maxFollowUps (default 2). Cancelled automatically if they reply first.',
    '- After they have replied, cold follow-ups stop. If our last real message then sits read for engagedNudgeDaysAfterRead (default 1 day), or unread for engagedNudgeDaysIfUnread (default 3), queue one short check-in (purpose nudge), up to maxEngagedNudges (default 2). Skip Not interested, Wrong number, Out of office, and Demo Booked. An operator internal note on that quiet thread is a signal to queue the nudge inside the next window.',
    conversationLine(read.kind, requester, videoDelivered),
    videoDelivered && booking
      ? `- The pitch video is already on this thread. Answer them, then include this booking link once so they can book a session and ask questions: ${booking}`
      : booking
        ? `- Booking link (ONLY after a clear call/demo/meeting ask — not after soft clarifications like “we also handle deliveries”): ${booking}`
        : '- No booking link in brief — ask a clarifying question instead of inventing a URL.',
    !videoDelivered && videoLines.length > 0
      ? '- Outreach videos: use on quiet follow-ups and after engagement before booking; never as the first cold DM unless they asked for a walkthrough.'
      : '',
    !videoDelivered && videoLines.length > 0
      ? '- When actually delivering a video file now (not merely offering one later), start with `[Video]` then a short caption (caption required — WhatsApp and inbox must match). Do NOT paste the raw URL — the send path attaches the uploaded file.'
      : '',
    ...videoLines,
    heard
      ? `What the clip already said (answer from this, do not paste the script, do not send the file again):\n${heard.slice(0, 4000)}`
      : '',
    firstDm ? `Playbook First DM: ${firstDm}` : '',
    handoff ? `Handoff when: ${handoff}` : '',
    doSay ? `Do say: ${doSay}` : '',
    neverSay ? `Never say: ${neverSay}` : '',
  ]
  return lines.filter(Boolean).join('\n')
}

function conversationLine(
  kind: 'identity' | 'stalled' | 'open',
  requester: boolean,
  videoDelivered: boolean,
): string {
  if (kind === 'identity') {
    return '- They asked who this is. Answer as a representative of the company. Do not say you are an AI, a bot, or automated. Do not attach a pitch in this message.'
  }
  if (kind === 'stalled') {
    return '- This chat is circling with no new information. Close in one line and stop. Do not pitch, do not ask another question, and do not say you think they are automated.'
  }
  if (requester) {
    return '- If they engage: if a rider already helped, take that number. If they are still looking, one short check. Do not send a pitch video.'
  }
  if (videoDelivered) {
    return '- The pitch video is already on the thread. Do not send another video and do not start with `[Video]`. Answer their latest message in one or two lines, then invite them to book a session.'
  }
  return '- If they already replied and the pitch video is not on the thread yet, the next message starts with `[Video]` and one short caption so the file is attached. Do not ask if they want it.'
}

function formatDeletedMessages(lead: Lead): string {
  const removed = lead.messages.filter((row) => row.deletedAt && row.text.trim())
  if (removed.length === 0) return ''
  return [
    'Deleted on WhatsApp (gone from the chat — do not repeat or answer them):',
    ...removed.slice(-4).map((row) => `- ${row.sender}: ${row.text.replace(/\s+/g, ' ').slice(0, 180)}`),
  ].join('\n')
}

function formatOperatorNotes(lead: Lead): string {
  const recent = lead.notes
    .slice(-12)
    .map((note) => {
      const author = note.author?.trim() || 'team'
      const text = note.text.replace(/\s+/g, ' ').trim()
      if (!text) return ''
      return `- [${note.time}] ${author}: ${text.slice(0, 400)}`
    })
    .filter(Boolean)
  if (recent.length === 0) return 'Internal notes: (none yet)'
  return `Internal notes (team-only — use for drafting, never send verbatim):\n${recent.join('\n')}`
}

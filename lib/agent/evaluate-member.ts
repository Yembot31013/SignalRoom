import { generateText, Output } from 'ai'
import { z } from 'zod'
import {
  hasAnyAiKey,
  resolveLanguageModel,
  resolveWorkspaceModelId,
} from '@/lib/ai/provider'
import {
  composeHeuristicOutreachDraft,
  outreachRoleVoiceHints,
  outreachVoiceInstructions,
} from '@/lib/agent/outreach-voice'
import {
  classifySignalRole,
  draftAngleForRole,
  looksLikeGroupManagement,
  looksLikeGroupStaffContent,
  signalRoleInstructions,
} from '@/lib/agent/signal-role'
import { workspaceLooksLogistics } from '@/lib/agent/vertical-addenda'
import { shouldExcludeChannelRole } from '@/lib/channels/member-roles'
import {
  hydrateMemberFromArchive,
  pickEvidenceQuote,
  pickEvidenceSnippets,
} from '@/lib/channels/hydrate-member-archive'
import { refreshInboxFromGroupActivity } from '@/lib/channels/refresh-inbox-from-group'
import { resolveWaSendableHandle } from '@/lib/channels/sendable-handle'
import { leadOwnsThread } from '@/lib/leads/thread-posture'
import { compactLearningsBlock } from '@/lib/agent/learnings-brief'
import { lintOutreachDraft } from '@/lib/agent/safety-lint'
import { projectBriefCompact } from '@/lib/docs/brief'
import { getLead, getListener, getTargetingScope, getWorkspace, saveMember } from '@/lib/repos'
import { nowIso, type AiMindCategory, type GroupMember, type MemberStatus } from '@/lib/schemas'
import { expandQueryVariants, textMatchesQuery } from '@/lib/search/query-match'

const evaluateOutputSchema = z.object({
  aiMindCategory: z.enum([
    'should-reach',
    'cant-reach-yet',
    'already-reached',
    'excluded',
    'passive',
  ]),
  status: z.enum(['high-intent', 'evaluating', 'reached-out', 'excluded', 'passive']),
  aiMindThought: z.string().min(1).max(600),
  reasoning: z.string().min(1).max(400),
  intentScore: z.number().min(0).max(100),
  proposedDraft: z.string().max(800).optional(),
  outreachDirection: z.string().max(280).optional(),
  /** Exact quote from history that best justifies the judgment — never invent. */
  evidenceQuote: z.string().max(280).optional(),
  /** One-line behaviour pattern grounded in their posts (for draft voice). */
  behaviorPattern: z.string().max(220).optional(),
  /** Role label for filters — fleet | shipper | unclear (or brief-aligned synonym). */
  signalRole: z.enum(['provider', 'requester', 'unclear', 'fleet', 'shipper']).optional(),
  /** Short thinking flow the operator can read. */
  mindThinking: z.string().max(500).optional(),
})

export type EvaluateMemberResult = z.infer<typeof evaluateOutputSchema> & {
  memberId: string
  skipped?: boolean
  skipReason?: string
}

export async function evaluateMemberMind(input: {
  member: GroupMember
  addToMind?: boolean
  force?: boolean
}): Promise<EvaluateMemberResult> {
  const { member } = input
  const listener = await getListener(member.listenerId)
  if (!listener) {
    return skipped(member.id, 'Listener missing')
  }
  const roleGate = shouldExcludeChannelRole(
    {
      isBot: member.isBot,
      isAdmin: member.isAdmin,
      displayName: member.name,
      handle: member.channelUserId,
    },
    { avoidAdmins: listener.avoidAdmins, groupName: listener.name },
  )
  const staffContent = looksLikeGroupStaffContent(
    [member.lastSnippet, ...(member.messages ?? []).map((row) => row.text)],
    { groupName: listener.name },
  )
  if (
    roleGate.exclude ||
    looksLikeGroupManagement(member.name, member.channelUserId) ||
    staffContent
  ) {
    const reasoning = staffContent
      ? 'Group staff / welcome-onboarding post — not an outreach target.'
      : roleGate.reason ||
        'Group management / admin-style account — not an outreach target.'
    const next = await saveMember({
      ...member,
      status: 'excluded',
      aiMindCategory: 'excluded',
      aiMindThought: '',
      reasoning,
      inMind: false,
      needsMindReview: false,
      signalRole: 'unclear',
      proposedDraft: undefined,
      outreachDirection: undefined,
      mindThinking: undefined,
    })
    return {
      memberId: next.id,
      aiMindCategory: 'excluded',
      status: 'excluded',
      aiMindThought: '',
      reasoning: next.reasoning,
      intentScore: 0,
      skipped: true,
      skipReason: member.isBot
        ? 'bot_excluded'
        : staffContent
          ? 'staff_excluded'
          : looksLikeGroupManagement(member.name, member.channelUserId)
            ? 'management_excluded'
            : 'admin_excluded',
    }
  }
  if (!input.force && (member.status === 'reached-out' || member.aiMindCategory === 'already-reached')) {
    return {
      memberId: member.id,
      aiMindCategory: 'already-reached',
      status: 'reached-out',
      aiMindThought:
        member.aiMindThought ||
          'First DM already sent — inbox reply drafts / schedule own the thread.',
      reasoning: member.reasoning || 'Already handed off.',
      intentScore: member.intentScore ?? 0,
      proposedDraft: member.proposedDraft,
      outreachDirection: member.outreachDirection,
      skipped: true,
      skipReason: 'already_reached',
    }
  }

  if (!input.force && member.inboxLeadId) {
    const linked = await getLead(member.inboxLeadId)
    if (linked && linked.workspaceId === member.workspaceId && leadOwnsThread(linked)) {
      await refreshInboxFromGroupActivity(member)
      const next = await saveMember({
        ...member,
        status: 'reached-out',
        aiMindCategory: 'already-reached',
        proposedDraft: undefined,
        needsMindReview: false,
        aiMindThought:
          'Already in inbox. New group lines stay on that thread — not another first DM.',
        reasoning: 'Linked lead is already in a conversation.',
        aiMindUpdatedAt: nowIso(),
      })
      return {
        memberId: next.id,
        aiMindCategory: 'already-reached',
        status: 'reached-out',
        aiMindThought: next.aiMindThought,
        reasoning: next.reasoning,
        intentScore: next.intentScore ?? 0,
        skipped: true,
        skipReason: 'already_in_inbox',
      }
    }
  }

  // Pull this sender’s archive rows by handle before judging — lean roster alone is too thin.
  let working = await hydrateMemberFromArchive(member, { minCached: 8, limit: 40 })

  if (listener.channel === 'whatsapp') {
    const sendable = resolveWaSendableHandle({
      handle: working.channelUserId,
      texts: [working.lastSnippet, ...working.messages.map((row) => row.text)],
    })
    if (!sendable) {
      const next = await saveMember({
        ...working,
        inMind: false,
        needsMindReview: false,
        aiMindCategory:
          working.aiMindCategory === 'should-reach' ? 'cant-reach-yet' : working.aiMindCategory,
        reasoning:
          working.reasoning ||
          'No sendable WhatsApp number (LID / junk id) — skip Mind until a real phone appears.',
      })
      return {
        memberId: next.id,
        aiMindCategory: next.aiMindCategory,
        status: next.status,
        aiMindThought: next.aiMindThought,
        reasoning: next.reasoning,
        intentScore: next.intentScore ?? 0,
        skipped: true,
        skipReason: 'not_sendable',
      }
    }
    if (sendable !== working.channelUserId) {
      working = await saveMember({ ...working, channelUserId: sendable })
    }
  }

  const workspace = await getWorkspace(working.workspaceId)
  const targeting = listener.targetingScopeId
    ? await getTargetingScope(listener.targetingScopeId)
    : null
  const history = working.messages
    .slice(-40)
    .map((row) => `[${row.time}] ${row.text}`)
    .join('\n')
  const offerLine =
    targeting?.offer?.trim() ||
    workspace?.docs.positioning.oneLiner.value?.trim() ||
    workspace?.docs.positioning.solution.value?.trim() ||
    undefined
  const logisticsVertical = workspaceLooksLogistics(workspace?.docs, targeting)
  const heuristicRole = logisticsVertical
    ? classifySignalRole(
        [working.lastSnippet, ...working.messages.map((row) => row.text)],
        { name: working.name },
      )
    : ('unclear' as const)
  const heuristic = heuristicEvaluate(working, offerLine, heuristicRole)
  let judgment = heuristic

  if (hasAnyAiKey() && (history.trim() || working.lastSnippet.trim())) {
    try {
      const modelId = resolveWorkspaceModelId({
        workspace,
        listener,
      })
      const learnings = await compactLearningsBlock({
        workspaceId: working.workspaceId,
        listenerId: working.listenerId,
      })
      const { output } = await generateText({
        model: resolveLanguageModel(modelId),
        instructions: [
          'You evaluate one WhatsApp/Telegram group member for SignalRoom outreach.',
          'Never invent quotes. Ground only on their FULL message history below + THIS workspace purpose/brief/learnings.',
          'Judge across multiple posts + their display name — not a single line in isolation.',
          'Group Management / Admin / Official — exclude, never draft outreach.',
          'Room staff welcome/onboarding that names THIS listener/group — exclude / blacklist.',
          'If history is thin or no pain signal: cant-reach-yet / passive — do not force outreach.',
          'should-reach + high-intent only when a clear fit for THIS workspace ICP appears.',
          'Never invent or guess a phone number. If the handle is not a real WhatsApp number, do not recommend should-reach.',
          logisticsVertical
            ? [
                'A name containing Logistics / Express / Courier / Fleet is usually a capacity operator (fleet), even if they posted a route.',
                signalRoleInstructions(),
                'proposedDraft: rewrite the brief offer into a short human chat line (≤~120 chars value line, ≤~450 chars whole DM). Never paste the full one-liner/feature list. Vary the soft CTA per person. Never invent “connect you with a courier/rider/fleet” unless that is literally the offer. Never end with “…” from cutting text.',
                'If role is shipper and the ICP/offer is fleet or ops software: cant-reach-yet, empty proposedDraft, do not push Mind.',
                'If role is fleet: pitch the brief offer to them.',
                'signalRole: fleet | shipper | unclear (required). unclear = not enough signal — do not invent a role.',
              ].join('\n')
            : [
                'This workspace is NOT a logistics/fleet vertical — do not invent courier/fleet/shipper framing.',
                'proposedDraft: rewrite the brief offer into a short human chat line (≤~120 chars value line, ≤~450 chars whole DM). Never paste the full one-liner/feature list. Vary the soft CTA per person. Never invent offers, prices, or partners. Never end with “…” from cutting text.',
                'signalRole: set unclear unless Operator learnings define another role vocabulary for this workspace.',
              ].join('\n'),
          'outreachDirection: plain words — who they are, why we care, what first DM does.',
          'aiMindThought: 2–4 plain sentences a non-technical operator gets — who, why reach or skip, what we will say.',
          'mindThinking: explain like to a smart teen — (1) what I noticed (2) what that means (3) what I will do. No jargon.',
          'evidenceQuote: copy ONE exact line from History that best proves your call (empty if none).',
          'behaviorPattern: optional one short line on how they show up.',
          outreachVoiceInstructions(listener.channel === 'telegram' ? 'telegram' : 'whatsapp', {
            docs: workspace?.docs,
            stage: 'first',
          }),
          ...(logisticsVertical
            ? [
                'If you set signalRole=fleet, proposedDraft must follow:',
                outreachRoleVoiceHints('fleet'),
                'If you set signalRole=shipper, proposedDraft must follow:',
                outreachRoleVoiceHints('shipper'),
              ]
            : []),
        ].join('\n'),
        prompt: [
          `Listener: ${listener.name}`,
          (listener.purposePrompt || targeting?.purpose)
            ? `Purpose:\n${(listener.purposePrompt || targeting?.purpose || '').trim().slice(0, 1800)}`
            : '',
          learnings,
          workspace ? `Brief:\n${projectBriefCompact(workspace.docs)}` : '',
          targeting
            ? `Targeting: offer=${targeting.offer}; problem=${targeting.customerProblem}; pains=${targeting.painTriggers.selected.join(', ')}; positive=${(targeting.positiveCriteria ?? []).slice(0, 10).join('; ')}; exclude=${targeting.negativeExclusions.selected.join(', ')}`
            : '',
          targeting?.bookingLink
            ? `Booking link (do NOT put in proposedDraft first DM): ${targeting.bookingLink}`
            : workspace?.docs.commercial.calendarLink.value
              ? `Booking link (do NOT put in proposedDraft first DM): ${workspace.docs.commercial.calendarLink.value}`
              : '',
          `Member display name: ${working.name}`,
          `Handle: ${working.channelUserId}`,
          logisticsVertical
            ? `Heuristic signal role (name+history): ${heuristicRole} — ${draftAngleForRole(heuristicRole)}`
            : 'Vertical: non-logistics — judge only against THIS workspace ICP.',
          `Messages in history block: ${working.messages.length} (roster count ${working.messagesCount})`,
          `Last snippet: ${working.lastSnippet || '(none)'}`,
          'History (oldest → newest):',
          history || '(empty)',
        ]
          .filter(Boolean)
          .join('\n'),
        output: Output.object({ schema: evaluateOutputSchema }),
      })
      if (output) judgment = output
    } catch {
      judgment = heuristic
    }
  }

  const canMindOnWhatsApp =
    listener.channel !== 'whatsapp' ||
    Boolean(
      resolveWaSendableHandle({
        handle: working.channelUserId,
        texts: [working.lastSnippet, ...working.messages.map((row) => row.text)],
      }),
    )
  const shouldAddToMind = Boolean(input.addToMind) && canMindOnWhatsApp
  const stamped = nowIso()
  const evidenceQuote = pickEvidenceQuote(working.messages, judgment.evidenceQuote)
  const evidenceSnippets = pickEvidenceSnippets(working.messages, evidenceQuote, 4)
  const behaviorPattern = judgment.behaviorPattern?.trim().slice(0, 220) || undefined
  const signalRole = judgment.signalRole ?? heuristicRole
  const mindThinking =
    judgment.mindThinking?.trim().slice(0, 500) ||
    buildFriendlyMindThinking(working, signalRole, judgment.reasoning)

  const rawDraft = judgment.proposedDraft?.trim() || ''
  const draftLint = rawDraft
    ? lintOutreachDraft(rawDraft, 'direct', { maxLength: 450, disallowCalendar: true })
    : { ok: true as const, flags: [] as Array<{ reason: string }> }
  const safeDraft = draftLint.ok ? rawDraft : ''
  const lintNote =
    !draftLint.ok && 'flags' in draftLint && draftLint.flags.length > 0
      ? `Draft blocked by safety lint (${draftLint.flags.map((f) => f.reason).join('; ')}). Rewrite before propose.`
      : ''
  const aiMindThought = [judgment.aiMindThought?.trim(), lintNote].filter(Boolean).join(' ')

  const next = await saveMember({
    ...working,
    status: judgment.status,
    aiMindCategory: judgment.aiMindCategory,
    aiMindThought: aiMindThought.slice(0, 600) || judgment.aiMindThought,
    reasoning: judgment.reasoning,
    intentScore: judgment.intentScore,
    signalRole,
    mindThinking,
    ...(safeDraft ? { proposedDraft: safeDraft } : {}),
    ...(judgment.outreachDirection ? { outreachDirection: judgment.outreachDirection } : {}),
    ...(evidenceQuote ? { evidenceQuote } : {}),
    ...(evidenceSnippets.length > 0 ? { evidenceSnippets } : {}),
    evidenceMessageCount: working.messages.length,
    ...(behaviorPattern ? { behaviorPattern } : {}),
    aiMindUpdatedAt: stamped,
    needsMindReview: false,
    ...(shouldAddToMind
      ? {
          inMind: true,
          mindAddedAt: working.mindAddedAt ?? stamped,
        }
      : {}),
    ...(!canMindOnWhatsApp && working.inMind ? { inMind: false } : {}),
  })

  return {
    memberId: next.id,
    aiMindCategory: next.aiMindCategory,
    status: next.status,
    aiMindThought: next.aiMindThought,
    reasoning: next.reasoning,
    intentScore: next.intentScore ?? 0,
    proposedDraft: next.proposedDraft,
    outreachDirection: next.outreachDirection,
    evidenceQuote: next.evidenceQuote,
    behaviorPattern: next.behaviorPattern,
  }
}

function heuristicEvaluate(
  member: GroupMember,
  offerLine?: string,
  signalRole: ReturnType<typeof classifySignalRole> = 'unclear',
): z.infer<typeof evaluateOutputSchema> {
  const blob = `${member.lastSnippet}\n${member.messages.map((m) => m.text).join('\n')}`.toLowerCase()
  const painHints = [
    'price',
    'cost',
    'help',
    'need',
    'looking for',
    'anyone',
    'recommend',
    'stuck',
    'issue',
    'rider',
    'deliver',
  ]
  const hit = painHints.some((word) => blob.includes(word)) || signalRole !== 'unclear'
  if (!member.messagesCount || !member.lastSnippet.trim()) {
    return {
      aiMindCategory: 'cant-reach-yet',
      status: 'passive',
      aiMindThought: 'No useful group messages from this person yet — waiting for a signal.',
      reasoning: 'Empty or silent history.',
      intentScore: 5,
    }
  }
  if (hit) {
    const pain = member.lastSnippet.slice(0, 90)
    // One-off shippers are usually not fleet/ops ICPs — never invent courier intros.
    if (signalRole === 'shipper') {
      return {
        aiMindCategory: 'cant-reach-yet',
        status: 'passive',
        aiMindThought:
          `They posted needing a one-off move (“${pain}”). That is a shipper, not a logistics company — skipping outreach unless the brief explicitly sells to shippers.`,
        reasoning: 'Shipper signal — not default Mind ICP.',
        intentScore: 28,
        signalRole: 'shipper',
        mindThinking: buildFriendlyMindThinking(member, 'shipper'),
      }
    }
    const briefOffer = offerLine?.trim()
    const fleetOffer =
      briefOffer || 'curious whether what we offer could help your ops'
    const unclearOffer =
      briefOffer || 'curious what you are trying to solve — happy to share the angle that fits'
    const offerForRole = signalRole === 'fleet' ? fleetOffer : unclearOffer
    return {
      aiMindCategory: 'should-reach',
      status: 'high-intent',
      aiMindThought:
        signalRole === 'fleet'
          ? `They look like a logistics/ops company. Latest: “${member.lastSnippet.slice(0, 120)}”. Worth a first DM with the workspace offer.`
          : `Signal is unclear. Latest: “${member.lastSnippet.slice(0, 120)}”. Soft qualify only.`,
      reasoning:
        signalRole === 'fleet' ? 'Logistics/ops brand signal.' : 'Weak but reachable signal.',
      intentScore: signalRole === 'fleet' ? 82 : 68,
      signalRole,
      mindThinking: buildFriendlyMindThinking(member, signalRole),
      outreachDirection: `${member.name} · ${signalRole} · cite (“${pain}”) · soft CTA, no calendar.`,
      proposedDraft: composeHeuristicOutreachDraft({
        memberName: member.name,
        pain,
        signalQuote: member.lastSnippet.slice(0, 100),
        company: member.company,
        role: member.role,
        signalRole,
        stage: 'first',
        offerLine: offerForRole,
      }),
    }
  }
  return {
    aiMindCategory: 'cant-reach-yet',
    status: 'evaluating',
    aiMindThought: `Watching ${member.name} — ${member.messagesCount} messages captured, no clear outreach trigger yet.`,
    reasoning: 'Active but no clear pain match.',
    intentScore: 35,
  }
}

function buildFriendlyMindThinking(
  member: GroupMember,
  signalRole: ReturnType<typeof classifySignalRole>,
  reasoning?: string,
): string {
  const msgCount = Math.max(member.messages.length, member.messagesCount ?? 0, 1)
  const noticed =
    msgCount > 1
      ? `I read ${msgCount} of their posts and their name (“${member.name}”).`
      : `I only have one clear post so far, plus their name (“${member.name}”).`
  const means =
    signalRole === 'fleet'
      ? 'That looks like a logistics/ops company (they move packages for others), not a random person needing one delivery.'
      : signalRole === 'shipper'
        ? 'That looks like a person/SME needing one delivery — usually not our customer if we sell to fleets.'
        : 'I still cannot tell if they run logistics or just need a delivery.'
  const action =
    signalRole === 'fleet'
      ? 'So I draft a first DM using only what this workspace offers them.'
      : signalRole === 'shipper'
        ? 'So I skip Mind outreach (no fake “I will find you a rider” pitch).'
        : 'So I wait — better than guessing wrong.'
  const extra =
    reasoning?.trim() && !/heuristic|matched/i.test(reasoning) ? ` (${reasoning.trim()})` : ''
  return `${noticed} ${means} ${action}${extra}`.trim().slice(0, 500)
}

function skipped(memberId: string, reason: string): EvaluateMemberResult {
  return {
    memberId,
    aiMindCategory: 'passive',
    status: 'passive',
    aiMindThought: '',
    reasoning: reason,
    intentScore: 0,
    skipped: true,
    skipReason: reason,
  }
}

export function memberMatchesSearch(
  member: GroupMember,
  opts: {
    query?: string
    status?: MemberStatus | 'all'
    speaking?: 'any' | 'speaking' | 'silent'
    needsMindReview?: boolean
    inMind?: boolean
    category?: AiMindCategory | 'all'
  },
): boolean {
  if (opts.status && opts.status !== 'all' && member.status !== opts.status) return false
  if (opts.category && opts.category !== 'all' && member.aiMindCategory !== opts.category) {
    return false
  }
  if (opts.needsMindReview === true && !member.needsMindReview) return false
  if (opts.inMind === true && member.inMind !== true) return false
  if (opts.inMind === false && member.inMind === true) return false
  const msgs = member.messagesCount ?? 0
  if (opts.speaking === 'speaking' && msgs <= 0) return false
  if (opts.speaking === 'silent' && msgs > 0) return false
  const needle = (opts.query ?? '').trim()
  if (!needle) return true
  const hay = [
    member.name,
    member.channelUserId,
    member.company,
    member.role,
    member.lastSnippet,
    member.aiMindThought,
    ...member.messages.map((row) => row.text),
  ]
    .filter(Boolean)
    .join(' ')
  return expandQueryVariants(needle).some((variant) => textMatchesQuery(hay, variant))
}

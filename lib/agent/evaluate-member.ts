import { generateText, Output } from 'ai'
import { z } from 'zod'
import { hasAnyAiKey, pickConfiguredModelId, resolveLanguageModel } from '@/lib/ai/provider'
import {
  composeHeuristicOutreachDraft,
  outreachVoiceInstructions,
} from '@/lib/agent/outreach-voice'
import {
  classifySignalRole,
  draftAngleForRole,
  signalRoleInstructions,
} from '@/lib/agent/signal-role'
import {
  hydrateMemberFromArchive,
  pickEvidenceQuote,
  pickEvidenceSnippets,
} from '@/lib/channels/hydrate-member-archive'
import { resolveWaSendableHandle } from '@/lib/channels/sendable-handle'
import { compactLearningsBlock } from '@/lib/agent/learnings-brief'
import { projectBriefCompact } from '@/lib/docs/brief'
import { getListener, getTargetingScope, getWorkspace, saveMember } from '@/lib/repos'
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
  if (member.isBot || (listener.avoidAdmins !== false && member.isAdmin)) {
    const reasoning = member.isBot
      ? 'Bot / helper account — not a human lead.'
      : 'Skipped for outreach because avoidAdmins is enabled.'
    const next = await saveMember({
      ...member,
      status: 'excluded',
      aiMindCategory: 'excluded',
      aiMindThought: '',
      reasoning,
      inMind: false,
      needsMindReview: false,
    })
    return {
      memberId: next.id,
      aiMindCategory: 'excluded',
      status: 'excluded',
      aiMindThought: '',
      reasoning: next.reasoning,
      intentScore: 0,
      skipped: true,
      skipReason: member.isBot ? 'bot_excluded' : 'admin_excluded',
    }
  }
  if (!input.force && (member.status === 'reached-out' || member.aiMindCategory === 'already-reached')) {
    return {
      memberId: member.id,
      aiMindCategory: 'already-reached',
      status: 'reached-out',
      aiMindThought:
        member.aiMindThought || 'First DM already sent — inbox agent owns replies.',
      reasoning: member.reasoning || 'Already handed off.',
      intentScore: member.intentScore ?? 0,
      proposedDraft: member.proposedDraft,
      outreachDirection: member.outreachDirection,
      skipped: true,
      skipReason: 'already_reached',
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
  const signalRole = classifySignalRole([
    working.lastSnippet,
    ...working.messages.map((row) => row.text),
  ])
  const heuristic = heuristicEvaluate(working, offerLine, signalRole)
  let judgment = heuristic

  if (hasAnyAiKey() && pickConfiguredModelId() && (history.trim() || working.lastSnippet.trim())) {
    try {
      const modelId = pickConfiguredModelId()!
      const learnings = await compactLearningsBlock({
        workspaceId: working.workspaceId,
        listenerId: working.listenerId,
      })
      const { output } = await generateText({
        model: resolveLanguageModel(modelId),
        instructions: [
          'You evaluate one WhatsApp/Telegram group member for SignalRoom outreach.',
          'Never invent quotes. Ground only on their FULL message history below + the listener purpose/brief.',
          'Judge the person across multiple posts when available — not a single line in isolation.',
          'If history is thin or no pain signal: cant-reach-yet / passive — do not force outreach.',
          'should-reach + high-intent only when a clear pain or buying signal appears.',
          'Never invent or guess a phone number. If the handle is not a real WhatsApp number, do not recommend should-reach.',
          signalRoleInstructions(),
          'If Operator learnings say shipper / referral follow-up, proposedDraft must NOT pitch dispatch software.',
          'proposedDraft: natural WhatsApp/Telegram first DM (never a group post, never a formal email). Match the signal role and any repeating behaviour pattern.',
          'outreachDirection: who + role (fleet|shipper) + pain cited + first-DM angle (operator-facing, not the message body).',
          'aiMindThought: one plain operator-facing paragraph — name the role (fleet vs shipper), what you think from their pattern across posts, and why reach or wait.',
          'evidenceQuote: copy ONE exact line from History that best proves your call (empty if none).',
          'behaviorPattern: optional one short line on how they show up (hiring often, posting loads, silent lurker, etc.).',
          outreachVoiceInstructions(listener.channel === 'telegram' ? 'telegram' : 'whatsapp'),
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
          `Member: ${working.name} (${working.channelUserId})`,
          `Heuristic signal role: ${signalRole} — ${draftAngleForRole(signalRole)}`,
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

  const next = await saveMember({
    ...working,
    status: judgment.status,
    aiMindCategory: judgment.aiMindCategory,
    aiMindThought: judgment.aiMindThought,
    reasoning: judgment.reasoning,
    intentScore: judgment.intentScore,
    ...(judgment.proposedDraft ? { proposedDraft: judgment.proposedDraft } : {}),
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
    const roleLabel =
      signalRole === 'fleet' ? 'fleet/ops' : signalRole === 'shipper' ? 'shipper' : 'unclear role'
    const shipperOffer =
      'we help people who need a reliable courier get drama-free same-day moves — happy to point you to someone solid'
    const fleetOffer =
      offerLine ||
      'we help courier fleets run cleaner dispatch and rider assignment'
    const unclearOffer =
      'curious whether you move packages yourself or run riders — happy to share the angle that fits'
    const offerForRole =
      signalRole === 'shipper'
        ? shipperOffer
        : signalRole === 'fleet'
          ? fleetOffer
          : unclearOffer
    return {
      aiMindCategory: 'should-reach',
      status: 'high-intent',
      aiMindThought: `Signal looks like a ${roleLabel}. Latest: “${member.lastSnippet.slice(0, 120)}”. ${draftAngleForRole(signalRole)}`,
      reasoning: `Heuristic matched (${roleLabel}).`,
      intentScore: signalRole === 'fleet' ? 82 : signalRole === 'shipper' ? 74 : 68,
      outreachDirection: `${draftAngleForRole(signalRole)} Cite (“${pain}”). Soft CTA, no calendar.`,
      proposedDraft: composeHeuristicOutreachDraft({
        memberName: member.name,
        pain,
        signalQuote: member.lastSnippet.slice(0, 100),
        company: member.company,
        role: member.role,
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

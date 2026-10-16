import {
  classifySignalRole,
  looksLikeGroupManagement,
  looksLikeGroupStaffContent,
  looksLikeLogisticsBrandName,
} from '@/lib/agent/signal-role'
import { saveMember } from '@/lib/repos'
import type { GroupMember, Listener } from '@/lib/schemas'

function memberTexts(member: GroupMember): string[] {
  return [member.lastSnippet, ...(member.messages ?? []).map((row) => row.text)]
}

function excludeFromMind(member: GroupMember, reasoning: string): GroupMember {
  return {
    ...member,
    inMind: false,
    needsMindReview: false,
    status: 'excluded',
    aiMindCategory: 'excluded',
    proposedDraft: undefined,
    outreachDirection: undefined,
    aiMindThought: '',
    mindThinking: undefined,
    evidenceQuote: undefined,
    evidenceSnippets: undefined,
    reasoning,
    signalRole: 'unclear',
  }
}

/**
 * Cheap heal (no LLM): pull staff/management off Mind, and queue true
 * logistics-brand mislabels OFF Mind until re-eval rewrites a full draft
 * (never leave “Updating analysis” cards with no Approve).
 */
export async function healMindMisclassifications(
  listener: Listener,
  members: GroupMember[],
): Promise<GroupMember[]> {
  if (listener.channel !== 'telegram') return members

  const next: GroupMember[] = []
  for (const member of members) {
    const texts = memberTexts(member)
    const isStaff =
      looksLikeGroupManagement(member.name, member.channelUserId) ||
      looksLikeGroupStaffContent(texts, { groupName: listener.name })

    if (isStaff && (member.inMind === true || member.needsMindReview === true)) {
      next.push(
        await saveMember(
          excludeFromMind(
            member,
            looksLikeGroupStaffContent(texts, { groupName: listener.name })
              ? 'Group staff / welcome-onboarding post — blacklisted from Mind.'
              : 'Group management / admin-style account — removed from Mind.',
          ),
        ),
      )
      continue
    }

    // Drop broken limbo cards left by older heal (no draft, “Updating analysis”).
    if (
      member.inMind === true &&
      !member.proposedDraft?.trim() &&
      /Updating analysis/i.test(member.aiMindThought || '')
    ) {
      const brand = looksLikeLogisticsBrandName(member.name)
      next.push(
        await saveMember({
          ...member,
          inMind: false,
          needsMindReview: brand,
          proposedDraft: undefined,
          outreachDirection: undefined,
          aiMindThought: '',
          mindThinking: undefined,
          reasoning: brand
            ? 'Queued for fresh fleet re-eval (cleared stuck card).'
            : 'Cleared stuck Mind card with no draft.',
          status: member.status === 'excluded' ? 'excluded' : 'passive',
          aiMindCategory:
            member.aiMindCategory === 'excluded' ? 'excluded' : 'passive',
        }),
      )
      continue
    }

    if (member.inMind !== true) {
      next.push(member)
      continue
    }

    const roleFromHistory = classifySignalRole(texts, { name: member.name })
    const labeledShipper =
      member.signalRole === 'shipper' ||
      /shipper/i.test(member.aiMindThought || '') ||
      /shipper/i.test(member.outreachDirection || '') ||
      /shipper/i.test(member.mindThinking || '')
    const likelyFleetBrand = looksLikeLogisticsBrandName(member.name)

    // Only force re-classify when the DISPLAY NAME is a logistics brand.
    // Do not yank random people into “fleet” limbo.
    if (likelyFleetBrand && labeledShipper && roleFromHistory !== 'shipper') {
      next.push(
        await saveMember({
          ...member,
          inMind: false,
          needsMindReview: true,
          signalRole: 'fleet',
          proposedDraft: undefined,
          outreachDirection: undefined,
          aiMindThought: '',
          mindThinking: undefined,
          reasoning: `“${member.name}” looks like a logistics brand that was labeled shipper — re-evaluating off Mind until a full draft is ready.`,
          status: 'evaluating',
          aiMindCategory: 'passive',
        }),
      )
      continue
    }

    // Shippers should not sit on Mind with courier-intro drafts for fleet ICPs.
    if (
      member.signalRole === 'shipper' ||
      (/shipper/i.test(member.aiMindThought || '') &&
        /connect.*(courier|rider|fleet)|reliable courier/i.test(
          `${member.proposedDraft || ''}\n${member.aiMindThought || ''}`,
        ))
    ) {
      if (roleFromHistory === 'shipper' || member.signalRole === 'shipper') {
        next.push(
          await saveMember({
            ...member,
            inMind: false,
            needsMindReview: false,
            proposedDraft: undefined,
            outreachDirection: undefined,
            aiMindThought: '',
            mindThinking: undefined,
            signalRole: 'shipper',
            status: 'passive',
            aiMindCategory: 'cant-reach-yet',
            reasoning:
              'One-off shipper — not Mind ICP when the workspace offer is for fleets/ops.',
          }),
        )
        continue
      }
    }

    if (!member.signalRole && roleFromHistory !== 'unclear') {
      next.push(await saveMember({ ...member, signalRole: roleFromHistory }))
      continue
    }

    next.push(member)
  }
  return next
}

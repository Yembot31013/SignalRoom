import { createId } from '@/lib/ids'
import { getListener, getMember, saveLead, saveMember } from '@/lib/repos'
import { nowIso } from '@/lib/schemas'

export type ProposeFromMemberInput = {
  workspaceId: string
  listenerId: string
  memberId: string
  draft: string
  outreachDirection: string
  reason: string
}

export type ProposeFromMemberResult = {
  ok: boolean
  leadId?: string
  memberId: string
  note: string
}

export async function proposeFromMember(
  input: ProposeFromMemberInput,
): Promise<ProposeFromMemberResult> {
  const member = await getMember(input.memberId)
  if (!member || member.listenerId !== input.listenerId) {
    return { ok: false, memberId: input.memberId, note: 'Member not found on this listener.' }
  }
  if (member.status === 'excluded' || member.aiMindCategory === 'excluded') {
    return { ok: false, memberId: input.memberId, note: 'Member is excluded.' }
  }
  const listener = await getListener(input.listenerId)
  if (!listener || listener.workspaceId !== input.workspaceId) {
    return { ok: false, memberId: input.memberId, note: 'Listener missing.' }
  }

  const draft = input.draft.trim()
  const outreachDirection = input.outreachDirection.trim()
  const reason = input.reason.trim() || 'Operator approved from Mind'

  if (member.inboxLeadId) {
    await saveMember({
      ...member,
      proposedDraft: draft,
      outreachDirection,
      inMind: true,
      aiMindThought:
        member.aiMindThought || `Lead already linked — draft refreshed (${reason}).`,
    })
    return {
      ok: true,
      leadId: member.inboxLeadId,
      memberId: input.memberId,
      note: 'Updated draft on existing linked lead. Awaiting operator approval.',
    }
  }

  const leadId = createId('lead')
  const handle = member.channelUserId
  await saveLead({
    id: leadId,
    workspaceId: input.workspaceId,
    listenerId: input.listenerId,
    memberId: member.id,
    name: member.name,
    role: member.role ?? '',
    company: member.company || listener.groupName || listener.name,
    bio: member.profileAbout ?? '',
    source: listener.groupName || listener.name,
    listenerName: listener.name,
    channel: listener.channel,
    phone: handle,
    handle,
    ...(member.avatarUrl ? { avatarUrl: member.avatarUrl } : {}),
    ...(member.profileAbout ? { profileAbout: member.profileAbout } : {}),
    inboxStatus: 'needs-reply',
    threadLabel: 'Needs reply',
    flaggedAsHot: member.status === 'high-intent',
    preview: draft.slice(0, 180),
    timestamp: nowIso(),
    unread: false,
    starred: false,
    intentScore: member.intentScore ?? 50,
    dealEstimate: '',
    signalQuote: member.lastSnippet.slice(0, 180),
    signalContext: reason,
    reasons: [reason],
    currentDraft: draft,
    outreachDirection,
    leadApproval: 'pending',
    messages: [],
    notes: [],
  })
  await saveMember({
    ...member,
    inboxLeadId: leadId,
    proposedDraft: draft,
    outreachDirection,
    inMind: true,
    status: member.status === 'passive' ? 'evaluating' : member.status,
    aiMindThought:
      member.aiMindThought ||
      `Proposed for outreach — waiting on operator approval (${reason}).`,
    aiMindUpdatedAt: nowIso(),
  })
  return {
    ok: true,
    leadId,
    memberId: input.memberId,
    note: 'Pending lead created. Operator must approve before send.',
  }
}

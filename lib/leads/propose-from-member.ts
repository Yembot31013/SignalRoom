import { createId } from '@/lib/ids'
import { getLead, getListener, getMember, saveLead, saveMember } from '@/lib/repos'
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
    const existingLead = await getLead(member.inboxLeadId)
    if (existingLead && existingLead.workspaceId === input.workspaceId) {
      await saveLead({
        ...existingLead,
        name: member.name || existingLead.name,
        role: member.role ?? existingLead.role,
        company: member.company || existingLead.company || listener.groupName || listener.name,
        bio: member.profileAbout ?? existingLead.bio,
        source: listener.groupName || listener.name,
        listenerName: listener.name,
        ...(member.avatarUrl ? { avatarUrl: member.avatarUrl } : {}),
        ...(member.profileAbout ? { profileAbout: member.profileAbout } : {}),
        preview: draft.slice(0, 180),
        timestamp: nowIso(),
        intentScore: member.intentScore ?? existingLead.intentScore,
        signalQuote: member.lastSnippet.slice(0, 180) || existingLead.signalQuote,
        signalContext: reason,
        reasons: Array.from(new Set([reason, ...existingLead.reasons])).slice(0, 8),
        currentDraft: draft,
        outreachDirection,
        leadApproval:
          existingLead.leadApproval === 'approved' ? 'approved' : 'pending',
      })
    }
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
  const stamped = nowIso()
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
    threadLabel: member.status === 'high-intent' ? 'Hot' : 'Needs reply',
    flaggedAsHot: member.status === 'high-intent',
    preview: draft.slice(0, 180),
    timestamp: stamped,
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
    notes: [
      {
        id: `note_${leadId}_seed`,
        author: 'Listener',
        text: [
          outreachDirection ? `Angle: ${outreachDirection}` : null,
          reason ? `Why: ${reason}` : null,
          member.lastSnippet ? `Signal: “${member.lastSnippet.slice(0, 140)}”` : null,
        ]
          .filter(Boolean)
          .join('\n'),
        time: stamped,
      },
    ].filter((note) => note.text.trim().length > 0),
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

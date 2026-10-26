import { lintOutreachDraft } from '@/lib/agent/safety-lint'
import { normalizeSignalRole } from '@/lib/leads/lead-signal-role'
import { refreshInboxFromGroupActivity } from '@/lib/channels/refresh-inbox-from-group'
import { resolveWaSendableHandle } from '@/lib/channels/sendable-handle'
import { createId } from '@/lib/ids'
import { leadOwnsThread } from '@/lib/leads/thread-posture'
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

function buildLeadProfile(input: {
  member: Awaited<ReturnType<typeof getMember>>
  listener: NonNullable<Awaited<ReturnType<typeof getListener>>>
  draft: string
  outreachDirection: string
  reason: string
}) {
  const { member, listener, draft, outreachDirection, reason } = input
  if (!member) {
    throw new Error('Member required')
  }

  const company =
    member.company?.trim() ||
    listener.groupName?.trim() ||
    listener.name.trim() ||
    ''
  const role = member.role?.trim() || ''
  const bio = (member.profileAbout ?? '').trim()
  const signalQuote = (
    member.evidenceQuote ||
    member.lastSnippet ||
    ''
  ).slice(0, 180)
  const signalContext = [
    member.behaviorPattern?.trim(),
    outreachDirection || reason,
    member.evidenceMessageCount && member.evidenceMessageCount > 1
      ? `Grounded in ${member.evidenceMessageCount} of their group messages.`
      : null,
    company
      ? `Active in ${company}${role ? ` as ${role}` : ''} — flagged by listener ${listener.name}.`
      : `Flagged by listener ${listener.name}.`,
  ]
    .filter((row): row is string => Boolean(row && row.trim()))
    .join(' ')

  const signalRole = normalizeSignalRole(member.signalRole)
  const reasons = Array.from(
    new Set(
      [
        reason,
        company ? `From ${company}` : null,
        role ? `Role: ${role}` : null,
        member.behaviorPattern ? member.behaviorPattern.slice(0, 80) : null,
        member.evidenceMessageCount && member.evidenceMessageCount > 0
          ? `${member.evidenceMessageCount} messages used for Mind`
          : member.messagesCount > 0
            ? `${member.messagesCount} group messages seen`
            : null,
        listener.groupName ? `Group: ${listener.groupName}` : null,
        member.status === 'high-intent' ? 'High-intent signal' : null,
      ].filter((row): row is string => Boolean(row && row.trim())),
    ),
  ).slice(0, 8)

  const sendable =
    listener.channel === 'whatsapp'
      ? resolveWaSendableHandle({
          handle: member.channelUserId,
          texts: [member.lastSnippet, ...(member.messages ?? []).map((row) => row.text)],
        })
      : member.channelUserId.trim()
  if (!sendable) {
    throw new Error('Member has no sendable WhatsApp number')
  }

  return {
    name: member.name.trim() || sendable,
    role,
    company,
    bio,
    source: listener.groupName || listener.name,
    listenerName: listener.name,
    phone: sendable,
    handle: sendable,
    preview: draft.slice(0, 180),
    intentScore: member.intentScore ?? 50,
    dealEstimate: '',
    signalQuote,
    signalContext,
    reasons,
    ...(signalRole ? { signalRole } : {}),
    outreachDirection,
    // Hot is earned by a real inbound interest reply (or operator), not by Mind score alone.
    flaggedAsHot: false,
    ...(member.avatarUrl ? { avatarUrl: member.avatarUrl } : {}),
    ...(member.profileAbout ? { profileAbout: member.profileAbout } : {}),
    ...(listener.channel === 'telegram' && member.telegramAccessHash
      ? { telegramAccessHash: member.telegramAccessHash }
      : {}),
  }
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

  if (
    listener.channel === 'whatsapp' &&
    !resolveWaSendableHandle({
      handle: member.channelUserId,
      texts: [member.lastSnippet, ...(member.messages ?? []).map((row) => row.text)],
    })
  ) {
    return {
      ok: false,
      memberId: input.memberId,
      note: `Cannot propose — roster handle “${member.channelUserId}” is not a WhatsApp phone Wassender can DM. Find the real number (searchMembers / resolveContact) first.`,
    }
  }

  const draft = input.draft.trim()
  const outreachDirection = input.outreachDirection.trim()
  const reason = input.reason.trim() || 'Operator approved from Mind'
  const lint = lintOutreachDraft(draft, 'direct', {
    maxLength: 450,
    disallowCalendar: true,
  })
  if (!lint.ok) {
    return {
      ok: false,
      memberId: input.memberId,
      note: `Draft blocked: ${lint.flags.map((f) => f.reason).join('; ')}`,
    }
  }
  const profile = buildLeadProfile({
    member,
    listener,
    draft,
    outreachDirection,
    reason,
  })

  if (member.inboxLeadId) {
    const existingLead = await getLead(member.inboxLeadId)
    if (existingLead && existingLead.workspaceId === input.workspaceId && leadOwnsThread(existingLead)) {
      await refreshInboxFromGroupActivity(member)
      await saveMember({
        ...member,
        status: 'reached-out',
        aiMindCategory: 'already-reached',
        proposedDraft: undefined,
        needsMindReview: false,
        aiMindThought:
          'Already in inbox. New group lines stay on that thread — not another first DM.',
        aiMindUpdatedAt: nowIso(),
      })
      return {
        ok: false,
        leadId: member.inboxLeadId,
        memberId: input.memberId,
        note: 'Already in an inbox thread. Did not queue another first DM. The new group line is on that lead.',
      }
    }
    if (existingLead && existingLead.workspaceId === input.workspaceId) {
      await saveLead({
        ...existingLead,
        ...profile,
        phone: profile.phone,
        handle: profile.handle,
        timestamp: nowIso(),
        currentDraft: draft,
        reasons: Array.from(new Set([...profile.reasons, ...existingLead.reasons])).slice(0, 8),
        leadApproval:
          existingLead.leadApproval === 'approved' ? 'approved' : 'pending',
      })
    }
    await saveMember({
      ...member,
      ...(listener.channel === 'whatsapp' && profile.phone !== member.channelUserId
        ? { channelUserId: profile.phone }
        : {}),
      proposedDraft: draft,
      outreachDirection,
      inMind: true,
      needsMindReview: false,
      status: member.status === 'reached-out' ? 'reached-out' : 'high-intent',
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
  const stamped = nowIso()
  await saveLead({
    id: leadId,
    workspaceId: input.workspaceId,
    listenerId: input.listenerId,
    memberId: member.id,
    channel: listener.channel,
    ...profile,
    inboxStatus: 'needs-reply',
    threadLabel: 'Needs reply',
    timestamp: stamped,
    unread: false,
    starred: false,
    currentDraft: draft,
    leadApproval: 'pending',
    messages: [],
    notes: [
      {
        id: `note_${leadId}_seed`,
        author: 'Listener',
        text: [
          profile.company ? `Company: ${profile.company}` : null,
          profile.role ? `Role: ${profile.role}` : null,
          outreachDirection ? `Angle: ${outreachDirection}` : null,
          reason ? `Why: ${reason}` : null,
          profile.signalQuote ? `Signal: “${profile.signalQuote.slice(0, 140)}”` : null,
        ]
          .filter(Boolean)
          .join('\n'),
        time: stamped,
      },
    ].filter((note) => note.text.trim().length > 0),
  })
  await saveMember({
    ...member,
    ...(listener.channel === 'whatsapp' && profile.phone !== member.channelUserId
      ? { channelUserId: profile.phone }
      : {}),
    inboxLeadId: leadId,
    proposedDraft: draft,
    outreachDirection,
    inMind: true,
    needsMindReview: false,
    status: member.status === 'reached-out' ? 'reached-out' : 'high-intent',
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

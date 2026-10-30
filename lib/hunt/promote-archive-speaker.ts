import {
  getMessageArchive,
  listArchiveMessagesBySender,
} from '@/lib/channels/message-archive'
import { shouldExcludeChannelRole } from '@/lib/channels/member-roles'
import { waSendableHandle } from '@/lib/channels/sendable-handle'
import { createId } from '@/lib/ids'
import { getListener, getMemberByHandle, saveMember } from '@/lib/repos'
import { nowIso, type GroupMember, type Listener } from '@/lib/schemas'

export type PromoteArchiveResult =
  | { ok: true; member: GroupMember; skipped?: false }
  | {
      ok: true
      member: GroupMember
      skipped: true
      skipReason: 'already_contacted' | 'role_excluded'
    }
  | { ok: false; skipReason: 'not_found' | 'listener_missing' }

/** Promote an archive-only speaker onto the lean roster (shared by agent tool + hunt). */
export async function promoteArchiveSpeaker(input: {
  listenerId: string
  handle: string
  name?: string
}): Promise<PromoteArchiveResult> {
  const listener = await getListener(input.listenerId)
  if (!listener) return { ok: false, skipReason: 'listener_missing' }

  const archive = await getMessageArchive(input.listenerId)
  const rows = archive
    ? await listArchiveMessagesBySender(archive, input.handle, { limit: 20 })
    : []

  let member = await getMemberByHandle(input.listenerId, input.handle)
  if (!member && rows.length === 0) {
    return { ok: false, skipReason: 'not_found' }
  }

  const sendable =
    listener.channel === 'whatsapp' ? waSendableHandle(input.handle) : null
  const rosterHandle = sendable ?? input.handle
  const displayName = input.name || rows[0]?.senderName || sendable || input.handle
  const role = shouldExcludeChannelRole(
    {
      isBot: member?.isBot,
      isAdmin: member?.isAdmin,
      displayName,
      handle: rosterHandle,
    },
    { avoidAdmins: listener.avoidAdmins, groupName: listener.name },
  )

  if (!member && sendable) {
    member = await getMemberByHandle(input.listenerId, sendable)
  }

  if (!member) {
    member = await saveMember(buildNewMember(listener, rosterHandle, displayName, rows, role))
  } else if (rows.length > 0) {
    member = await mergeArchiveRows(member, rows)
  }

  if (
    member.status === 'reached-out' ||
    member.aiMindCategory === 'already-reached' ||
    member.inboxLeadId
  ) {
    return { ok: true, member, skipped: true, skipReason: 'already_contacted' }
  }

  if (role.exclude || member.status === 'excluded') {
    return { ok: true, member, skipped: true, skipReason: 'role_excluded' }
  }

  return { ok: true, member }
}

function buildNewMember(
  listener: Listener,
  rosterHandle: string,
  displayName: string,
  rows: Array<{ id: string; text: string; sentAt: string }>,
  role: { exclude: boolean; reason: string },
): GroupMember {
  return {
    id: createId('mem'),
    workspaceId: listener.workspaceId,
    listenerId: listener.id,
    channelUserId: rosterHandle,
    name: displayName,
    company: '',
    messagesCount: rows.length,
    lastActiveAt: rows[0]?.sentAt ?? nowIso(),
    status: role.exclude ? 'excluded' : 'passive',
    aiMindCategory: role.exclude ? 'excluded' : 'passive',
    aiMindThought: '',
    inMind: false,
    needsMindReview: !role.exclude,
    lastSnippet: rows[0]?.text.slice(0, 280) ?? '',
    reasoning: role.exclude
      ? role.reason
      : 'Promoted from message archive for agent review.',
    messages: rows
      .slice(0, 8)
      .reverse()
      .map((row) => ({
        id: row.id,
        text: row.text.slice(0, 280),
        time: row.sentAt,
        direction: 'received' as const,
        isLeadSignal: false,
      })),
  }
}

async function mergeArchiveRows(
  member: GroupMember,
  rows: Array<{ id: string; text: string; sentAt: string }>,
): Promise<GroupMember> {
  const known = new Set(member.messages.map((item) => item.id))
  const fresh = rows
    .filter((row) => !known.has(row.id))
    .map((row) => ({
      id: row.id,
      text: row.text.slice(0, 280),
      time: row.sentAt,
      direction: 'received' as const,
      isLeadSignal: false,
    }))
  if (fresh.length === 0) return member
  return saveMember({
    ...member,
    messagesCount: Math.max(member.messagesCount, member.messages.length + fresh.length),
    lastSnippet: fresh[0]?.text ?? member.lastSnippet,
    lastActiveAt: fresh[0]?.time ?? member.lastActiveAt,
    messages: [...member.messages, ...fresh.reverse()].slice(-12),
  })
}

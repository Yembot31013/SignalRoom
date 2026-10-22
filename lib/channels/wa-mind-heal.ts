import { resolveWaSendableHandle, waSendableHandle } from '@/lib/channels/sendable-handle'
import { saveMember } from '@/lib/repos'
import type { GroupMember } from '@/lib/schemas'

/**
 * Upgrade LID/junk WA handles when a real phone appears in recent text,
 * or pull non-sendable cards out of Mind so approve never targets fake IDs.
 */
export async function healWhatsAppMindMember(member: GroupMember): Promise<GroupMember> {
  const texts = [
    member.lastSnippet,
    ...(member.messages ?? []).map((row) => row.text),
  ]
  const resolved = resolveWaSendableHandle({ handle: member.channelUserId, texts })

  if (resolved && resolved !== member.channelUserId) {
    return saveMember({
      ...member,
      channelUserId: resolved,
    })
  }

  if (!resolved && member.inMind === true && !member.inboxLeadId) {
    return saveMember({
      ...member,
      inMind: false,
      needsMindReview: false,
    })
  }

  return member
}

/** Best-effort pass over a roster list (used by members GET). */
export async function healWhatsAppMindRoster(members: GroupMember[]): Promise<GroupMember[]> {
  const next: GroupMember[] = []
  for (const member of members) {
    if (waSendableHandle(member.channelUserId)) {
      next.push(member)
      continue
    }
    next.push(await healWhatsAppMindMember(member))
  }
  return next
}

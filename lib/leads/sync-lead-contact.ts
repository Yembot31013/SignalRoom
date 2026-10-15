import { resolveWaSendableHandle } from '@/lib/channels/sendable-handle'
import { saveLead } from '@/lib/repos'
import type { GroupMember, Lead } from '@/lib/schemas'

/**
 * Keep inbox lead phone/handle aligned with the roster member’s current
 * sendable WA number (heal may upgrade LID → E.164 after the lead was created).
 */
export async function syncLeadContactFromMember(
  lead: Lead,
  member: GroupMember,
): Promise<{ lead: Lead; sendable: string | null }> {
  if (lead.channel !== 'whatsapp') {
    const handle = member.channelUserId.trim()
    return { lead, sendable: handle || null }
  }

  const sendable = resolveWaSendableHandle({
    handle: member.channelUserId,
    texts: [member.lastSnippet, ...(member.messages ?? []).map((row) => row.text)],
  })
  if (!sendable) {
    return { lead, sendable: null }
  }
  if (lead.phone === sendable && lead.handle === sendable) {
    return { lead, sendable }
  }
  const next = await saveLead({
    ...lead,
    phone: sendable,
    handle: sendable,
  })
  return { lead: next, sendable }
}

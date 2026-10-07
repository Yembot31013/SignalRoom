import { getWassenderContactInfo, getWassenderContactPicture } from '@/lib/channels/wassender-client'
import { jidToHandle } from '@/lib/channels/wassender-parse'
import {
  PROFILE_PAGE_SIZE,
  awaitingProfilePicture,
  needsProfileRefresh,
} from '@/lib/channels/profile-freshness'
import { logger } from '@/lib/logger'
import { getLead, getListener, getMember, saveLead, saveMember } from '@/lib/repos'
import { nowIso, type GroupMember, type Lead } from '@/lib/schemas'

export { PROFILE_PAGE_SIZE, awaitingProfilePicture, needsProfileRefresh }

const CONCURRENCY = 2

export type ResolvedContactProfile = {
  handle: string
  name?: string
  about?: string
  avatarUrl?: string
  verifiedName?: string
}

/** Resolve WhatsApp contact name / about / picture via Wasender. */
export async function resolveWhatsAppContactProfile(
  rawHandle: string,
): Promise<ResolvedContactProfile> {
  const handle = jidToHandle(rawHandle)
  const info = await getWassenderContactInfo(handle)
  let avatarUrl = safeHttpUrl(info?.imgUrl)
  if (!avatarUrl) {
    avatarUrl = safeHttpUrl(await getWassenderContactPicture(handle))
  }
  return {
    handle,
    ...(info?.name ? { name: info.name } : {}),
    ...(info?.status ? { about: info.status } : {}),
    ...(info?.verifiedName ? { verifiedName: info.verifiedName } : {}),
    ...(avatarUrl ? { avatarUrl } : {}),
  }
}

export async function enrichMemberProfile(
  member: GroupMember,
  channel: 'whatsapp' | 'telegram',
): Promise<GroupMember> {
  if (channel !== 'whatsapp') return member
  if (!needsProfileRefresh(member)) return member
  if (!(await getListener(member.listenerId))) return member

  const profile = await resolveWhatsAppContactProfile(member.channelUserId)

  // Re-read so concurrent inbound message updates are not clobbered.
  const latest = (await getMember(member.id)) ?? member
  if (!(await getListener(latest.listenerId))) return latest
  if (!needsProfileRefresh(latest)) return latest

  const betterName = pickDisplayName(latest.name, profile)
  const next: GroupMember = {
    ...latest,
    ...(betterName ? { name: betterName } : {}),
    ...(profile.avatarUrl ? { avatarUrl: profile.avatarUrl } : {}),
    ...(profile.about ? { profileAbout: profile.about } : {}),
    profileSyncedAt: nowIso(),
  }
  await saveMember(next)

  if (next.inboxLeadId) {
    await mirrorProfileToLead(next.inboxLeadId, next)
  }

  logger.debug('contact.profile', 'member enriched', {
    memberId: member.id,
    listenerId: member.listenerId,
    hasAvatar: Boolean(next.avatarUrl),
    hasAbout: Boolean(next.profileAbout),
  })
  return next
}

export async function enrichLeadProfile(lead: Lead): Promise<Lead> {
  if (lead.channel !== 'whatsapp') return lead
  if (!needsProfileRefresh(lead)) return lead

  const profile = await resolveWhatsAppContactProfile(lead.handle || lead.phone)

  // Re-read so concurrent DM appends are not clobbered.
  const latest = (await getLead(lead.id)) ?? lead
  if (!needsProfileRefresh(latest)) return latest

  const betterName = pickDisplayName(latest.name, profile)
  const next: Lead = {
    ...latest,
    ...(betterName ? { name: betterName } : {}),
    ...(profile.avatarUrl ? { avatarUrl: profile.avatarUrl } : {}),
    ...(profile.about ? { profileAbout: profile.about } : {}),
    profileSyncedAt: nowIso(),
  }
  await saveLead(next)
  return next
}

/**
 * Enrich profiles for a small visible page only (avoids Wasender 429s on large groups).
 * Prefer passing `memberIds` for the currently rendered roster page.
 * Returns the updated members so the client can merge without re-fetching the roster.
 */
export async function enrichListenerMemberProfiles(
  listenerId: string,
  members: GroupMember[],
  options?: { memberIds?: string[]; limit?: number },
): Promise<{ queued: number; members: GroupMember[] }> {
  const listener = await getListener(listenerId)
  if (!listener || listener.channel !== 'whatsapp') return { queued: 0, members: [] }

  const limit = Math.min(Math.max(options?.limit ?? PROFILE_PAGE_SIZE, 1), PROFILE_PAGE_SIZE)
  const allow = options?.memberIds?.length ? new Set(options.memberIds) : null
  const queue = members
    .filter((member) => (allow ? allow.has(member.id) : true))
    .filter((member) => needsProfileRefresh(member))
    .sort((a, b) => (b.messagesCount ?? 0) - (a.messagesCount ?? 0))
    .slice(0, limit)

  if (queue.length === 0) return { queued: 0, members: [] }

  logger.info('contact.profile', 'enriching listener members', {
    listenerId,
    slug: listener.slug,
    queued: queue.length,
  })

  const updated: GroupMember[] = []
  for (let i = 0; i < queue.length; i += CONCURRENCY) {
    const chunk = queue.slice(i, i + CONCURRENCY)
    const results = await Promise.all(
      chunk.map(async (member) => {
        try {
          return await enrichMemberProfile(member, listener.channel)
        } catch (error) {
          logger.warn('contact.profile', 'member enrich failed', {
            memberId: member.id,
            error: error instanceof Error ? error.message : 'unknown',
          })
          // Stamp sync so a dead Wasender contact is not retried every page load.
          await markMemberProfileAttempted(member.id).catch(() => undefined)
          return (await getMember(member.id)) ?? member
        }
      }),
    )
    updated.push(...results)
  }
  return { queued: queue.length, members: updated }
}

export async function enrichLeadsMissingAvatars(leads: Lead[]): Promise<void> {
  const queue = leads
    .filter((lead) => lead.channel === 'whatsapp' && needsProfileRefresh(lead))
    .slice(0, PROFILE_PAGE_SIZE)
  if (queue.length === 0) return
  for (let i = 0; i < queue.length; i += CONCURRENCY) {
    const chunk = queue.slice(i, i + CONCURRENCY)
    await Promise.all(
      chunk.map(async (lead) => {
        try {
          await enrichLeadProfile(lead)
        } catch (error) {
          logger.warn('contact.profile', 'lead enrich failed', {
            leadId: lead.id,
            error: error instanceof Error ? error.message : 'unknown',
          })
        }
      }),
    )
  }
}

async function markMemberProfileAttempted(memberId: string): Promise<void> {
  const latest = await getMember(memberId)
  if (!latest || latest.profileSyncedAt) return
  await saveMember({ ...latest, profileSyncedAt: nowIso() })
}

async function mirrorProfileToLead(leadId: string, member: GroupMember): Promise<void> {
  const lead = await getLead(leadId)
  if (!lead) return
  await saveLead({
    ...lead,
    ...(member.avatarUrl ? { avatarUrl: member.avatarUrl } : {}),
    ...(member.profileAbout ? { profileAbout: member.profileAbout } : {}),
    ...(member.profileSyncedAt ? { profileSyncedAt: member.profileSyncedAt } : {}),
    name:
      member.name && !member.name.includes('@') && member.name !== member.channelUserId
        ? member.name
        : lead.name,
  })
}

function pickDisplayName(
  current: string,
  profile: ResolvedContactProfile,
): string | undefined {
  const candidate = profile.verifiedName || profile.name
  if (!candidate) return undefined
  const cleaned = candidate.trim()
  if (!cleaned || cleaned.includes('@')) return undefined
  const currentIsHandle =
    !current.trim() ||
    current === profile.handle ||
    current.includes('@') ||
    /^\d{8,}$/.test(current.replace(/\D/g, ''))
  return currentIsHandle ? cleaned : undefined
}

export function safeHttpUrl(value: string | null | undefined): string | undefined {
  if (!value || typeof value !== 'string') return undefined
  const trimmed = value.trim()
  if (!trimmed.startsWith('https://') && !trimmed.startsWith('http://')) return undefined
  return trimmed
}

import { getWassenderContactInfo, getWassenderContactPicture } from '@/lib/channels/wassender-client'
import { jidToHandle } from '@/lib/channels/wassender-parse'
import { logger } from '@/lib/logger'
import { getLead, getListener, getMember, saveLead, saveMember } from '@/lib/repos'
import { nowIso, type GroupMember, type Lead } from '@/lib/schemas'

const PROFILE_TTL_MS = 7 * 24 * 60 * 60 * 1000
const MISSING_AVATAR_RETRY_MS = 6 * 60 * 60 * 1000
const MAX_BATCH = 24
const CONCURRENCY = 3

export type ResolvedContactProfile = {
  handle: string
  name?: string
  about?: string
  avatarUrl?: string
  verifiedName?: string
}

export function needsProfileRefresh(input: {
  avatarUrl?: string
  profileSyncedAt?: string
}): boolean {
  if (!input.profileSyncedAt) return true
  const syncedAt = Date.parse(input.profileSyncedAt)
  if (!Number.isFinite(syncedAt)) return true
  const age = Date.now() - syncedAt
  if (!input.avatarUrl && age >= MISSING_AVATAR_RETRY_MS) return true
  return age >= PROFILE_TTL_MS
}

/** True when the client should keep polling for a picture still in flight. */
export function awaitingProfilePicture(input: {
  avatarUrl?: string
  profileSyncedAt?: string
}): boolean {
  if (input.avatarUrl) return false
  return !input.profileSyncedAt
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

/** Background-friendly: enrich a capped set of members missing fresh avatars. */
export async function enrichListenerMemberProfiles(
  listenerId: string,
  members: GroupMember[],
): Promise<void> {
  const listener = await getListener(listenerId)
  if (!listener || listener.channel !== 'whatsapp') return

  const queue = members
    .filter((member) => needsProfileRefresh(member))
    .sort((a, b) => (b.messagesCount ?? 0) - (a.messagesCount ?? 0))
    .slice(0, MAX_BATCH)

  if (queue.length === 0) return

  logger.info('contact.profile', 'enriching listener members', {
    listenerId,
    slug: listener.slug,
    queued: queue.length,
  })

  for (let i = 0; i < queue.length; i += CONCURRENCY) {
    const chunk = queue.slice(i, i + CONCURRENCY)
    await Promise.all(
      chunk.map(async (member) => {
        try {
          await enrichMemberProfile(member, listener.channel)
        } catch (error) {
          logger.warn('contact.profile', 'member enrich failed', {
            memberId: member.id,
            error: error instanceof Error ? error.message : 'unknown',
          })
        }
      }),
    )
  }
}

export async function enrichLeadsMissingAvatars(leads: Lead[]): Promise<void> {
  const queue = leads
    .filter((lead) => lead.channel === 'whatsapp' && needsProfileRefresh(lead))
    .slice(0, MAX_BATCH)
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

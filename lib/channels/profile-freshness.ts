const PROFILE_TTL_MS = 7 * 24 * 60 * 60 * 1000
const MISSING_AVATAR_RETRY_MS = 6 * 60 * 60 * 1000

/** How many profiles to enrich / show per radar page. */
export const PROFILE_PAGE_SIZE = 10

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

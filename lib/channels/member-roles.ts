import { looksLikeGroupManagement } from '@/lib/agent/signal-role'

/** Roles we never treat as normal outreach targets. */
export type ChannelMemberRoleFlags = {
  isAdmin?: boolean
  isBot?: boolean
  isDeleted?: boolean
  /** Custom title like Owner / MD still maps to admin/creator on Telegram. */
  roleTitle?: string
  /** Display name — catches “Gofernets Management” style staff accounts. */
  displayName?: string
  handle?: string
}

/**
 * Exclude bots, deleted accounts, and (when avoidAdmins) admins/owners/creators.
 * Also excludes obvious group-management display names even when Telegram
 * did not flag isAdmin (common on TG), and names that are just the group itself.
 */
export function shouldExcludeChannelRole(
  flags: ChannelMemberRoleFlags,
  options?: { avoidAdmins?: boolean; groupName?: string },
): { exclude: boolean; reason: string } {
  if (flags.isDeleted) {
    return { exclude: true, reason: 'Deleted Telegram account.' }
  }
  if (flags.isBot) {
    return { exclude: true, reason: 'Bot / helper account — not a human lead.' }
  }
  if (options?.avoidAdmins !== false && flags.isAdmin) {
    return {
      exclude: true,
      reason: 'Admin / owner / privileged role — skipped because avoidAdmins is enabled.',
    }
  }
  if (
    options?.avoidAdmins !== false &&
    looksLikeGroupManagement(flags.displayName ?? '', flags.handle)
  ) {
    return {
      exclude: true,
      reason: 'Group management / admin-style display name — not an outreach target.',
    }
  }
  if (
    options?.avoidAdmins !== false &&
    looksLikeGroupNameAlias(flags.displayName ?? '', options?.groupName)
  ) {
    return {
      exclude: true,
      reason: 'Display name matches the group — almost always staff / the room itself.',
    }
  }
  return { exclude: false, reason: '' }
}

/** "Gofernets" / "Gofernets™" when the listener is "Gofernets Jobs". */
export function looksLikeGroupNameAlias(displayName: string, groupName?: string): boolean {
  const name = normalizeGroupToken(displayName)
  const group = normalizeGroupToken(groupName ?? '')
  if (!name || !group || name.length < 4) return false
  if (name === group) return true
  if (group.startsWith(name) && name.length >= 6) return true
  if (name.startsWith(group) && group.length >= 6) return true
  const nameCore = stripGroupNoise(name)
  const groupCore = stripGroupNoise(group)
  if (!nameCore || !groupCore || nameCore.length < 4) return false
  return nameCore === groupCore || groupCore.startsWith(nameCore) || nameCore.startsWith(groupCore)
}

function normalizeGroupToken(value: string): string {
  return value
    .replace(/[™®©]/g, '')
    .replace(/[_|]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase()
}

function stripGroupNoise(value: string): string {
  return value
    .replace(/\b(jobs?|group|official|community|ng|nigeria|lagos)\b/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

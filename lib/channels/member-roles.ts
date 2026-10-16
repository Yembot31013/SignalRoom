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
 * did not flag isAdmin (common on TG).
 */
export function shouldExcludeChannelRole(
  flags: ChannelMemberRoleFlags,
  options?: { avoidAdmins?: boolean },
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
  return { exclude: false, reason: '' }
}

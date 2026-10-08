/** Roles we never treat as normal outreach targets. */
export type ChannelMemberRoleFlags = {
  isAdmin?: boolean
  isBot?: boolean
  isDeleted?: boolean
  /** Custom title like Owner / MD still maps to admin/creator on Telegram. */
  roleTitle?: string
}

/**
 * Exclude bots, deleted accounts, and (when avoidAdmins) admins/owners/creators.
 * Normal members stay eligible even if they have a vanity chat title.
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
  return { exclude: false, reason: '' }
}

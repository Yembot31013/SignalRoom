/** Label helpers for channel group pickers — keep free of MTProto imports (client-safe). */

export function formatGroupMemberLabel(input: {
  memberCount?: number
  isAdmin?: boolean
  busy?: boolean
}): string {
  if (input.busy) return 'Counting members…'
  if (typeof input.memberCount === 'number' && input.memberCount > 0) {
    return `${input.memberCount} members${input.isAdmin ? ' · admin' : ''}`
  }
  if (input.isAdmin) return 'Admin · member count unavailable'
  return 'Member count unavailable'
}

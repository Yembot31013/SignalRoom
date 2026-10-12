import { deriveInboxStatus } from '@/lib/channels/inbox-status'
import type { Lead } from '@/lib/schemas'

/** Return a copy with inboxStatus re-derived from messages when it drifted. */
export function withHealedInboxStatus(lead: Lead): Lead {
  const inboxStatus = deriveInboxStatus(lead.messages ?? [])
  if (inboxStatus === (lead.inboxStatus ?? 'needs-reply')) return lead
  return { ...lead, inboxStatus }
}

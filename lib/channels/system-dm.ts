import { getKv } from '@/lib/kv'
import { getLead, getLeadByHandle, keys, saveLead } from '@/lib/repos'
import { deriveInboxStatus, inboxThreadLabel } from '@/lib/channels/inbox-status'
import { resolveThreadLabelAfterOutbound } from '@/lib/inbox/classify-reply'
import { jidToHandle } from '@/lib/channels/wassender-parse'
import { nowIso, type Lead, type ThreadMessage } from '@/lib/schemas'

const SYSTEM_SENDERS = new Set(['agent', 'system'])

/** True when the thread has at least one SignalRoom-sent 1:1 (not phone "me"). */
export function wasInitiatedBySystem(lead: Lead): boolean {
  return lead.messages.some((item) => SYSTEM_SENDERS.has(item.sender))
}

export async function hasSystemInitiatedDm(
  channel: Lead['channel'],
  handle: string,
): Promise<boolean> {
  const id = await getKv().get(keys.systemDmInitiated(channel, jidToHandle(handle)))
  return typeof id === 'string' && id.length > 0
}

/**
 * Persist an outbound 1:1 that SignalRoom sent. Call this when the app sends —
 * never from raw WhatsApp `message.sent` webhooks (those include phone sends).
 */
export async function recordSystemDirectSend(input: {
  channel: Lead['channel']
  leadId: string
  externalId: string
  text: string
  sentAt?: string
  status?: ThreadMessage['status']
}): Promise<Lead> {
  const lead = await getLead(input.leadId)
  if (!lead) {
    throw new Error(`Lead ${input.leadId} not found for system DM record`)
  }
  const handle = jidToHandle(lead.phone.trim() || lead.handle.trim())
  if (!handle) {
    throw new Error(`Lead ${input.leadId} has no phone/handle for system DM record`)
  }
  const time = input.sentAt ?? nowIso()
  const outbound: ThreadMessage = {
    id: input.externalId,
    sender: 'agent',
    text: input.text,
    time,
    status: input.status ?? 'sent',
  }
  const messages = [...lead.messages, outbound].slice(-80)
  const inboxStatus = deriveInboxStatus(messages)
  const fallbackLabel = inboxThreadLabel(inboxStatus)
  const next = await saveLead({
    ...lead,
    preview: input.text.slice(0, 180),
    timestamp: time,
    unread: false,
    inboxStatus,
    threadLabel: resolveThreadLabelAfterOutbound({
      previousLabel: lead.threadLabel,
      fallbackLabel,
    }),
    messages,
  })
  const kv = getKv()
  await kv.set(keys.systemDmInitiated(input.channel, handle), next.id)
  await kv.set(
    keys.messageAnchor(input.channel, input.externalId),
    { kind: 'lead', id: next.id },
    { ex: 60 * 60 * 24 * 14 },
  )
  return next
}

/** Resolve a lead only if SignalRoom initiated the 1:1 (key or agent/system messages). */
export async function resolveSystemInitiatedLead(
  channel: Lead['channel'],
  rawHandle: string,
): Promise<Lead | null> {
  const handle = jidToHandle(rawHandle)
  const kv = getKv()
  const keyedId = await kv.get(keys.systemDmInitiated(channel, handle))
  if (typeof keyedId === 'string') {
    const lead = await getLead(keyedId)
    if (lead) return lead
  }
  const lead = await getLeadByHandle(channel, handle)
  if (!lead || !wasInitiatedBySystem(lead)) return null
  // Backfill index for older agent/system threads.
  await kv.set(keys.systemDmInitiated(channel, handle), lead.id)
  return lead
}

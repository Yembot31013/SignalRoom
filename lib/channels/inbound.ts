import { createId } from '@/lib/ids'
import { getKv } from '@/lib/kv'
import { logger } from '@/lib/logger'
import { nowIso } from '@/lib/schemas'
import {
  getLead,
  getLeadByHandle,
  getListenerByGroup,
  getMember,
  keys,
  listMembers,
  saveLead,
  saveMember,
} from '@/lib/repos'
import { jidToHandle } from '@/lib/channels/wassender-parse'
import type { DeliveryStatus, ParsedInboundMessage, ParsedWebhookEvent } from '@/lib/channels/types'
import type { GroupMember, Lead, ThreadMessage } from '@/lib/schemas'

type MessageAnchor = { kind: 'member' | 'lead'; id: string }

export async function ingestWebhookEvent(
  channel: 'whatsapp' | 'telegram',
  event: ParsedWebhookEvent,
): Promise<{ accepted: boolean; duplicate?: boolean; ignored?: boolean }> {
  if (event.kind === 'inbound') {
    return ingestInboundMessage(channel, event.message)
  }
  if (event.kind === 'deleted') {
    const marked = await markDeleted(channel, event.externalId)
    return { accepted: marked, ignored: !marked }
  }
  if (event.kind === 'receipt' || event.kind === 'sent') {
    const status: DeliveryStatus = event.kind === 'sent' ? 'sent' : event.status
    const updated = await markDelivery(channel, event.externalId, status)
    return { accepted: updated, ignored: !updated }
  }
  return { accepted: false, ignored: true }
}

export async function ingestInboundMessage(
  channel: 'whatsapp' | 'telegram',
  message: ParsedInboundMessage,
): Promise<{ accepted: boolean; duplicate: boolean }> {
  const kv = getKv()
  const first = await kv.set(keys.webhookDedupe(channel, message.externalId), 1, {
    nx: true,
    ex: 60 * 60 * 24 * 3,
  })
  if (!first) return { accepted: false, duplicate: true }

  if (message.isDirect) {
    return ingestDirectReply(channel, message)
  }

  const listener = await getListenerByGroup(channel, message.groupId)
  if (!listener) {
    logger.info('webhook.inbound', 'no listener for group', { channel, groupId: message.groupId })
    return { accepted: true, duplicate: false }
  }
  const members = await listMembers(listener.id)
  const existing = members.find((member) => member.channelUserId === message.senderId)
  const inbound = {
    id: message.externalId,
    text: message.text,
    time: message.sentAt,
    direction: 'received' as const,
    isLeadSignal: false,
  }
  if (existing) {
    const next: GroupMember = {
      ...existing,
      lastActiveAt: message.sentAt,
      messagesCount: existing.messagesCount + 1,
      lastSnippet: snippet(message.text, existing),
      messages: [...existing.messages, inbound].slice(-40),
    }
    await saveMember(next)
    await rememberAnchor(channel, message.externalId, { kind: 'member', id: existing.id })
    if (existing.inboxLeadId) {
      await appendLeadMessage(existing.inboxLeadId, {
        id: message.externalId,
        sender: 'lead',
        text: message.text,
        time: message.sentAt,
      })
    }
  } else {
    const created: GroupMember = {
      id: createId('mem'),
      workspaceId: listener.workspaceId,
      listenerId: listener.id,
      channelUserId: message.senderId,
      name: message.senderName,
      company: '',
      messagesCount: 1,
      lastActiveAt: message.sentAt,
      status: 'evaluating',
      aiMindCategory: 'should-reach',
      aiMindThought: 'Inbound group message captured from webhook.',
      lastSnippet: message.text.slice(0, 280),
      reasoning: 'Raw webhook ingest — scoring happens in the listener agent.',
      messages: [inbound],
    }
    await saveMember(created)
    await rememberAnchor(channel, message.externalId, { kind: 'member', id: created.id })
  }
  logger.info('webhook.inbound', 'stored group message', {
    listenerId: listener.id,
    groupId: message.groupId,
  })
  return { accepted: true, duplicate: false }
}

async function ingestDirectReply(
  channel: 'whatsapp' | 'telegram',
  message: ParsedInboundMessage,
): Promise<{ accepted: boolean; duplicate: boolean }> {
  const handle = jidToHandle(message.senderId)
  const lead = await getLeadByHandle(channel, handle)
  if (!lead) {
    logger.info('webhook.inbound', 'direct message ignored until this number is a lead', {
      channel,
      senderId: handle,
    })
    return { accepted: true, duplicate: false }
  }
  await appendLeadMessage(lead.id, {
    id: message.externalId,
    sender: 'lead',
    text: message.text,
    time: message.sentAt,
  })
  await rememberAnchor(channel, message.externalId, { kind: 'lead', id: lead.id })
  return { accepted: true, duplicate: false }
}

async function markDeleted(channel: 'whatsapp' | 'telegram', externalId: string): Promise<boolean> {
  const deletedAt = nowIso()
  const anchor = await readAnchor(channel, externalId)
  if (!anchor) return false
  if (anchor.kind === 'member') {
    const members = await membersMaybe(anchor.id)
    if (!members) return false
    await saveMember({
      ...members,
      messages: members.messages.map((item) =>
        item.id === externalId ? { ...item, deletedAt } : item,
      ),
    })
    if (members.inboxLeadId) {
      await patchLeadMessage(members.inboxLeadId, externalId, { deletedAt })
    }
    return true
  }
  await patchLeadMessage(anchor.id, externalId, { deletedAt })
  return true
}

async function markDelivery(
  channel: 'whatsapp' | 'telegram',
  externalId: string,
  status: DeliveryStatus,
): Promise<boolean> {
  const anchor = await readAnchor(channel, externalId)
  if (!anchor) return false
  if (anchor.kind === 'member') {
    const member = await membersMaybe(anchor.id)
    if (!member) return false
    await saveMember({
      ...member,
      messages: member.messages.map((item) =>
        item.id === externalId ? { ...item, deliveryStatus: status } : item,
      ),
    })
    if (member.inboxLeadId) {
      await patchLeadMessage(member.inboxLeadId, externalId, { status })
    }
    return true
  }
  await patchLeadMessage(anchor.id, externalId, { status })
  return true
}

async function appendLeadMessage(leadId: string, message: ThreadMessage): Promise<void> {
  const lead = await getLead(leadId)
  if (!lead) return
  const next: Lead = {
    ...lead,
    preview: message.text.slice(0, 180),
    timestamp: message.time,
    unread: message.sender === 'lead',
    inboxStatus: message.sender === 'lead' ? 'got-reply' : lead.inboxStatus,
    messages: [...lead.messages, message].slice(-80),
  }
  await saveLead(next)
}

async function patchLeadMessage(
  leadId: string,
  messageId: string,
  patch: Partial<ThreadMessage>,
): Promise<void> {
  const lead = await getLead(leadId)
  if (!lead) return
  await saveLead({
    ...lead,
    messages: lead.messages.map((item) => (item.id === messageId ? { ...item, ...patch } : item)),
  })
}

async function rememberAnchor(
  channel: 'whatsapp' | 'telegram',
  messageId: string,
  anchor: MessageAnchor,
): Promise<void> {
  await getKv().set(keys.messageAnchor(channel, messageId), anchor, { ex: 60 * 60 * 24 * 14 })
}

async function readAnchor(
  channel: 'whatsapp' | 'telegram',
  messageId: string,
): Promise<MessageAnchor | null> {
  const raw = await getKv().get(keys.messageAnchor(channel, messageId))
  if (!raw || typeof raw !== 'object') return null
  const record = raw as { kind?: unknown; id?: unknown }
  if ((record.kind !== 'member' && record.kind !== 'lead') || typeof record.id !== 'string') {
    return null
  }
  return { kind: record.kind, id: record.id }
}

async function membersMaybe(id: string): Promise<GroupMember | null> {
  return getMember(id)
}

function snippet(text: string, existing: GroupMember): string {
  return text.slice(0, 280) || existing.lastSnippet
}

import { createId } from '@/lib/ids'
import { getKv } from '@/lib/kv'
import { logger } from '@/lib/logger'
import { getListenerByGroup, keys, listMembers, saveMember } from '@/lib/repos'
import type { ParsedInboundMessage } from '@/lib/channels/types'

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
    logger.info('webhook.inbound', 'direct message ignored (group listeners only)', {
      channel,
      senderId: message.senderId,
    })
    return { accepted: true, duplicate: false }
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
    await saveMember({
      ...existing,
      lastActiveAt: message.sentAt,
      messagesCount: existing.messagesCount + 1,
      lastSnippet: message.text.slice(0, 280),
      messages: [...existing.messages, inbound].slice(-40),
    })
  } else {
    await saveMember({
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
    })
  }
  logger.info('webhook.inbound', 'stored group message', {
    listenerId: listener.id,
    groupId: message.groupId,
  })
  return { accepted: true, duplicate: false }
}

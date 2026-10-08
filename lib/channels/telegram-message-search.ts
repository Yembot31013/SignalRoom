import { Api, type TelegramClient } from 'teleproto'

export type TelegramSearchHit = {
  externalId: string
  senderId: string
  senderName: string
  text: string
  sentAt: string
}

/** Keyword search inside a Telegram group via MTProto — bounded, never full history dump. */
export async function searchTelegramGroupMessages(
  client: TelegramClient,
  groupId: string,
  query: string,
  options?: { limit?: number },
): Promise<TelegramSearchHit[]> {
  const needle = query.trim()
  if (!needle) return []
  const limit = Math.max(1, Math.min(options?.limit ?? 20, 40))
  const messages = await client.getMessages(groupId, { limit, search: needle })
  const hits: TelegramSearchHit[] = []

  for (const message of messages) {
    if (!(message instanceof Api.Message)) continue
    if (!message.message?.trim()) continue
    const from = message.fromId
    const senderId =
      from instanceof Api.PeerUser ? String(from.userId) : undefined
    if (!senderId) continue
    const sender = message.sender
    const senderName =
      sender && sender instanceof Api.User
        ? [sender.firstName, sender.lastName].filter(Boolean).join(' ').trim() ||
          (sender.username ? `@${sender.username}` : senderId)
        : senderId
    hits.push({
      externalId: `tg_${groupId}_${message.id}`,
      senderId,
      senderName,
      text: message.message.trim().slice(0, 400),
      sentAt: message.date ? new Date(message.date * 1000).toISOString() : new Date().toISOString(),
    })
  }
  return hits
}

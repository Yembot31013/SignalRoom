import { Api, type TelegramClient } from 'teleproto'
import type { ParsedInboundMessage } from '@/lib/channels/types'

export type TelegramParticipantRow = {
  id: string
  name: string
  handle: string
  isAdmin: boolean
  isBot: boolean
  /** Decimal string — needed for cold 1:1 DMs. */
  accessHash?: string
}

type UserWithParticipant = Api.User & {
  participant?: Api.TypeChannelParticipant | Api.TypeChatParticipant
}

function userRow(user: UserWithParticipant): TelegramParticipantRow | null {
  if (user.deleted) return null
  const id = String(user.id)
  const username = user.username ? `@${user.username}` : undefined
  const name = [user.firstName, user.lastName].filter(Boolean).join(' ').trim()
  const participant = user.participant
  const isAdmin = Boolean(
    participant instanceof Api.ChannelParticipantAdmin ||
      participant instanceof Api.ChannelParticipantCreator ||
      participant instanceof Api.ChatParticipantAdmin ||
      participant instanceof Api.ChatParticipantCreator,
  )
  let accessHash: string | undefined
  if (user.accessHash != null) {
    try {
      accessHash = String(user.accessHash)
    } catch {
      accessHash = undefined
    }
  }
  return {
    id,
    name: name || username || id,
    handle: username || id,
    isAdmin,
    isBot: Boolean(user.bot),
    ...(accessHash ? { accessHash } : {}),
  }
}

/** Lean sample of recent members (excludes bots/deleted). */
export async function listTelegramParticipants(
  client: TelegramClient,
  groupId: string,
  options?: { limit?: number },
): Promise<TelegramParticipantRow[]> {
  const limit = Math.max(1, Math.min(options?.limit ?? 500, 3000))
  const users = await client.getParticipants(groupId, {
    limit,
    showTotal: true,
  })

  const rows: TelegramParticipantRow[] = []
  for (const user of users) {
    if (!(user instanceof Api.User)) continue
    const row = userRow(user as UserWithParticipant)
    if (!row || row.isBot) continue
    rows.push(row)
  }
  return rows
}

/**
 * Admins/owners + bots — Telegram often only exposes these in the Members UI
 * when the group hides the full roster. We mark them excluded for outreach.
 */
export async function listTelegramPrivilegedParticipants(
  client: TelegramClient,
  groupId: string,
): Promise<TelegramParticipantRow[]> {
  const byId = new Map<string, TelegramParticipantRow>()

  for (const filter of [
    new Api.ChannelParticipantsAdmins(),
    new Api.ChannelParticipantsBots(),
  ]) {
    try {
      const users = await client.getParticipants(groupId, {
        limit: 200,
        filter,
        showTotal: false,
      })
      for (const user of users) {
        if (!(user instanceof Api.User)) continue
        const row = userRow(user as UserWithParticipant)
        if (!row) continue
        const prior = byId.get(row.id)
        byId.set(row.id, {
          ...row,
          isAdmin: Boolean(
            prior?.isAdmin ||
              row.isAdmin ||
              filter instanceof Api.ChannelParticipantsAdmins,
          ),
          isBot: Boolean(
            prior?.isBot || row.isBot || filter instanceof Api.ChannelParticipantsBots,
          ),
        })
      }
    } catch {
      // Older basic groups may reject channel filters — ignore.
    }
  }

  return [...byId.values()]
}

export async function fetchTelegramRecentGroupMessages(
  client: TelegramClient,
  groupId: string,
  options?: { limit?: number },
): Promise<ParsedInboundMessage[]> {
  const limit = Math.max(1, Math.min(options?.limit ?? 150, 400))
  const messages = await client.getMessages(groupId, { limit })
  const out: ParsedInboundMessage[] = []

  for (const message of messages) {
    if (!(message instanceof Api.Message)) continue
    if (!message.message?.trim()) continue
    if (message.out) continue
    const senderId = message.fromId ? peerUserId(message.fromId) : undefined
    if (!senderId) continue
    const sender = message.sender
    const senderName =
      sender && sender instanceof Api.User
        ? [sender.firstName, sender.lastName].filter(Boolean).join(' ').trim() ||
          (sender.username ? `@${sender.username}` : senderId)
        : senderId
    const sentAt = message.date
      ? new Date(message.date * 1000).toISOString()
      : new Date().toISOString()
    out.push({
      externalId: `tg_${groupId}_${message.id}`,
      groupId,
      senderId,
      senderName,
      text: message.message.trim(),
      sentAt,
      isDirect: false,
    })
  }

  // Oldest → newest so history stacks naturally.
  return out.reverse()
}

function peerUserId(peer: Api.TypePeer): string | undefined {
  if (peer instanceof Api.PeerUser) return String(peer.userId)
  return undefined
}

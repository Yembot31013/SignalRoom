import type { TelegramClient } from 'teleproto'
import { Api } from 'teleproto'
import { returnBigInt } from 'teleproto/Helpers'
import { AppError } from '@/lib/errors'
import { telegramRpcCode } from '@/lib/channels/telegram-auth-errors'

export type ResolveTelegramDmPeerOptions = {
  groupId?: string
  username?: string
  /** Cached access_hash from a prior prepare / Mind capture (decimal string). */
  accessHash?: string
  /**
   * Telegram message ids this user sent in the listener group.
   * Used with InputPeerUserFromMessage for cold outreach (no inbound DM required).
   */
  groupMessageIds?: number[]
}

/**
 * Resolve a Telegram DM peer so sendMessage has access_hash.
 * Bare numeric user ids fail with “Could not find the input entity”
 * unless the session has already seen that user (dialog / group / message).
 */
export async function resolveTelegramDmPeer(
  client: TelegramClient,
  to: string,
  options?: ResolveTelegramDmPeerOptions,
): Promise<Api.TypeEntityLike> {
  const raw = to.trim()
  if (!raw) {
    throw new AppError('validation', 'No Telegram handle to message.')
  }

  const username =
    options?.username?.trim().replace(/^@/, '') ||
    (raw.startsWith('@') ? raw.slice(1) : undefined)
  const numericId = /^\d+$/.test(raw) ? raw : undefined

  if (numericId && options?.accessHash?.trim()) {
    try {
      const peer = new Api.InputPeerUser({
        userId: returnBigInt(numericId),
        accessHash: returnBigInt(options.accessHash.trim()),
      })
      return await client.getEntity(peer)
    } catch {
      /* stale hash — fall through to live resolve */
    }
  }

  const candidates: string[] = []
  if (username) candidates.push(username)
  if (raw.startsWith('@')) candidates.push(raw.slice(1))
  if (numericId) candidates.push(numericId)
  else candidates.push(raw)

  for (const candidate of candidates) {
    try {
      return await client.getEntity(candidate)
    } catch {
      /* try next */
    }
  }

  // Warm recent dialogs into the session entity cache.
  try {
    await client.getDialogs({ limit: 80 })
  } catch {
    /* ignore */
  }
  for (const candidate of candidates) {
    try {
      return await client.getEntity(candidate)
    } catch {
      /* try next */
    }
  }

  if (options?.groupId?.trim() && numericId) {
    const fromGroup = await resolvePeerViaGroup(client, options.groupId.trim(), numericId, {
      username,
      groupMessageIds: options.groupMessageIds,
    })
    if (fromGroup) return fromGroup
  }

  throw new AppError(
    'upstream',
    'Telegram peer not resolved yet — cold outreach needs their group identity (access hash or a group message). Prepare contact retries a light group lookup. This is not a privacy block; privacy-restricted contacts fail with a different error.',
  )
}

/** Pull access_hash from a resolved User / InputPeerUser when present. */
export function telegramAccessHashFromEntity(entity: unknown): string | null {
  if (!entity || typeof entity !== 'object') return null
  const row = entity as { accessHash?: unknown }
  if (row.accessHash == null) return null
  try {
    return String(returnBigInt(row.accessHash as string | number | bigint))
  } catch {
    return null
  }
}

/** Parse `tg_<groupId>_<telegramMsgId>` history ids → telegram message id. */
export function telegramMsgIdFromHistoryId(id: string): number | null {
  const match = id.trim().match(/_(\d+)$/)
  if (!match) return null
  const n = Number(match[1])
  return Number.isFinite(n) && n > 0 ? n : null
}

async function resolvePeerViaGroup(
  client: TelegramClient,
  groupId: string,
  userId: string,
  options?: { username?: string; groupMessageIds?: number[] },
): Promise<Api.TypeEntityLike | null> {
  const username = options?.username
  const messageIds = [...new Set((options?.groupMessageIds ?? []).filter((id) => id > 0))].slice(
    -8,
  )

  // Best cold-outreach path: peer from a message they already sent in the group.
  if (messageIds.length > 0) {
    try {
      const channel = await client.getInputEntity(groupId)
      for (const msgId of [...messageIds].reverse()) {
        try {
          const peer = new Api.InputPeerUserFromMessage({
            peer: channel,
            msgId,
            userId: returnBigInt(userId),
          })
          return await client.getEntity(peer)
        } catch {
          /* try older message */
        }
      }
    } catch {
      /* group entity missing */
    }
  }

  // Targeted channel participant lookup (seconds — not archive backfill).
  try {
    const channel = await client.getEntity(groupId)
    const participantRef = username
      ? username
      : new Api.PeerUser({ userId: returnBigInt(userId) })
    const result = await client.invoke(
      new Api.channels.GetParticipant({
        channel,
        participant: participantRef,
      }),
    )
    const users = 'users' in result ? result.users : []
    for (const user of users) {
      if (user instanceof Api.User && String(user.id) === userId) {
        return user
      }
    }
  } catch {
    /* basic groups / hidden members */
  }

  if (username) {
    try {
      const users = await client.getParticipants(groupId, {
        limit: 20,
        filter: new Api.ChannelParticipantsSearch({ q: username }),
        showTotal: false,
      })
      for (const user of users) {
        if (user instanceof Api.User && String(user.id) === userId) return user
        if (
          user instanceof Api.User &&
          user.username &&
          user.username.toLowerCase() === username.toLowerCase()
        ) {
          return user
        }
      }
    } catch {
      /* ignore */
    }
  }

  try {
    const users = await client.getParticipants(groupId, { limit: 500, showTotal: false })
    for (const user of users) {
      if (user instanceof Api.User && String(user.id) === userId) {
        return user
      }
    }
  } catch {
    /* basic groups / hidden members */
  }

  // Recent group messages load senders into the entity cache (still light).
  try {
    await client.getMessages(groupId, { limit: 200 })
    return await client.getEntity(userId)
  } catch {
    return null
  }
}

/** Operator-facing Telegram DM failure copy (privacy, flood, entity, etc.). */
export function friendlyTelegramDmError(error: unknown): string {
  const code = telegramRpcCode(error)
  const raw =
    error instanceof Error
      ? error.message
      : typeof error === 'string'
        ? error
        : 'Telegram DM failed'

  if (
    code === 'USER_PRIVACY_RESTRICTED' ||
    /USER_PRIVACY_RESTRICTED/i.test(raw) ||
    (/privacy/i.test(raw) && /restrict|prevent|allow/i.test(raw))
  ) {
    return 'Telegram privacy is blocking cold DMs from this account (USER_PRIVACY_RESTRICTED). They must allow DMs from everyone, add you, or message you first — we cannot force a first DM past that setting.'
  }
  if (code === 'PEER_FLOOD' || /PEER_FLOOD/i.test(raw)) {
    return 'Telegram is rate-limiting new DMs from this account (PEER_FLOOD). Wait and send fewer first messages, or warm the account with normal chats.'
  }
  if (code === 'USER_IS_BLOCKED' || /USER_IS_BLOCKED/i.test(raw)) {
    return 'This person blocked your Telegram account — cannot DM.'
  }
  if (code === 'INPUT_USER_DEACTIVATED' || /deactivated|deleted/i.test(raw)) {
    return 'This Telegram account is deleted or deactivated.'
  }
  if (code === 'USERNAME_NOT_OCCUPIED' || /USERNAME_NOT_OCCUPIED/i.test(raw)) {
    return 'That Telegram username no longer exists.'
  }
  if (
    /Could not find the input entity/i.test(raw) ||
    /input entity/i.test(raw) ||
    /PEER_ID_INVALID/i.test(raw) ||
    /peer not resolved/i.test(raw) ||
    /Prepare this contact/i.test(raw) ||
    /Prepare contact/i.test(raw)
  ) {
    return 'Telegram peer not resolved yet — cold outreach needs their group identity. Prepare contact runs a light group lookup (uses their group messages / access hash). This is not a privacy block.'
  }
  if (/FLOOD/i.test(code) || /FLOOD_WAIT/i.test(raw) || /\bwait of \d+\s*seconds?\b/i.test(raw)) {
    return 'Telegram asked us to slow down. Wait a minute, then retry this DM.'
  }
  if (error instanceof AppError && error.message.trim()) return error.message
  if (raw.trim()) return raw.trim().slice(0, 280)
  return 'Telegram DM failed.'
}

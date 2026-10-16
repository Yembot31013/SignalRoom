import {
  friendlyTelegramDmError,
  resolveTelegramDmPeer,
  telegramAccessHashFromEntity,
  telegramMsgIdFromHistoryId,
} from '@/lib/channels/telegram-dm'
import { telegramClientFromSession } from '@/lib/channels/telegram-login'
import { AppError } from '@/lib/errors'
import {
  getConnectionByChannel,
  getLead,
  getListener,
  getMember,
  saveLead,
  saveMember,
} from '@/lib/repos'
import type { Lead } from '@/lib/schemas'

export type WarmTelegramDmResult = {
  ready: boolean
  lead: Lead
  accessHash?: string
  error?: string
}

/**
 * Light Telegram peer prepare for one lead — NOT archive sync.
 * Prefers Mind-captured access_hash + their group message ids for cold outreach.
 */
export async function warmTelegramDmPeer(input: {
  leadId: string
  workspaceId: string
  /** When false, resolve only — caller persists (e.g. Mind approve). Default true. */
  persist?: boolean
}): Promise<WarmTelegramDmResult> {
  const lead = await getLead(input.leadId)
  if (!lead || lead.workspaceId !== input.workspaceId) {
    throw new AppError('not_found', 'Lead not found.')
  }
  if (lead.channel !== 'telegram') {
    throw new AppError('validation', 'Prepare contact is only for Telegram leads.')
  }

  const to = lead.phone.trim() || lead.handle.trim()
  if (!to) {
    throw new AppError('validation', 'This lead has no Telegram id to prepare.')
  }

  const connection = await getConnectionByChannel(input.workspaceId, 'telegram')
  if (!connection?.sessionRef || connection.status !== 'connected') {
    throw new AppError('channel_disconnected', 'Telegram is not connected yet.')
  }

  const listener = lead.listenerId ? await getListener(lead.listenerId) : null
  const member = lead.memberId ? await getMember(lead.memberId) : null
  const usernameHint =
    member?.channelUserId?.startsWith('@')
      ? member.channelUserId
      : member?.name?.startsWith('@')
        ? member.name
        : undefined
  const accessHashHint = lead.telegramAccessHash || member?.telegramAccessHash
  const groupMessageIds = (member?.messages ?? [])
    .map((row) => telegramMsgIdFromHistoryId(row.id))
    .filter((id): id is number => id != null)

  const client = await telegramClientFromSession(connection.sessionRef)
  try {
    const entity = await resolveTelegramDmPeer(client, to, {
      ...(listener?.groupId ? { groupId: listener.groupId } : {}),
      ...(usernameHint ? { username: usernameHint } : {}),
      ...(accessHashHint ? { accessHash: accessHashHint } : {}),
      ...(groupMessageIds.length ? { groupMessageIds } : {}),
    })
    const accessHash = telegramAccessHashFromEntity(entity) || accessHashHint
    if (!accessHash) {
      return { ready: true, lead }
    }

    // Keep Mind member hash fresh for future proposes.
    if (member && member.telegramAccessHash !== accessHash) {
      await saveMember({ ...member, telegramAccessHash: accessHash })
    }

    if (input.persist === false) {
      return { ready: true, lead, accessHash }
    }
    const next = await saveLead({ ...lead, telegramAccessHash: accessHash })
    return { ready: true, lead: next, accessHash }
  } catch (error) {
    const message = friendlyTelegramDmError(error)
    return { ready: false, lead, error: message }
  } finally {
    try {
      await client.disconnect()
    } catch {
      /* ignore */
    }
  }
}

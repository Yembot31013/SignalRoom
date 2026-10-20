import { AppError } from '@/lib/errors'
import { createId } from '@/lib/ids'
import { nowIso } from '@/lib/schemas'
import { getConnection, getConnectionByChannel, saveConnection } from '@/lib/repos'
import {
  clearTelegramLoginPending,
  getTelegramLoginPending,
  saveTelegramLoginPending,
  telegramClientFromSession,
  telegramSendLoginCode,
  telegramSignInWithCode,
  telegramSignInWithPassword,
} from '@/lib/channels/telegram-login'
import {
  friendlyTelegramLoginError,
  isTelegramPasswordInvalid,
  isTelegramSessionDead,
} from '@/lib/channels/telegram-auth-errors'
import {
  resolveTelegramMemberCount,
  telegramEntityTitle,
} from '@/lib/channels/telegram-group-meta'
import type { ChannelAdapter, ConnectContinueInput, ConnectStartInput } from './types'

/**
 * Telegram user-account adapter backed by teleproto (MTProto).
 * Connection.sessionRef holds a StringSession — never a bot token.
 */
export const telegramAdapter: ChannelAdapter = {
  channel: 'telegram',

  async getConnectionStatus(workspaceId) {
    const connection = await getConnectionByChannel(workspaceId, 'telegram')
    return connection?.status ?? 'disconnected'
  },

  async startConnect(input: ConnectStartInput) {
    if (!input.phone?.trim()) {
      throw new AppError('validation', 'Telegram login needs the phone on your account')
    }
    const phone = input.phone.trim()
    const sent = await telegramSendLoginCode(phone)

    const existing = await getConnectionByChannel(input.workspaceId, 'telegram')
    const connection = await saveConnection({
      id: existing?.id ?? createId('conn'),
      workspaceId: input.workspaceId,
      channel: 'telegram',
      status: 'pending',
      displayName: phone,
      updatedAt: nowIso(),
      lastError: undefined,
    })

    await saveTelegramLoginPending(connection.id, {
      phone,
      phoneCodeHash: sent.phoneCodeHash,
      session: sent.session,
      phase: 'code',
    })

    return {
      connectionId: connection.id,
      status: 'pending' as const,
      needsCode: true,
      hint: sent.isCodeViaApp
        ? 'Telegram sent a login code to your other devices (type: app). Enter it below.'
        : 'Telegram sent a login code by SMS. Enter it below.',
    }
  },

  async continueConnect(input: ConnectContinueInput) {
    const existing = await getConnection(input.connectionId)
    if (!existing || existing.channel !== 'telegram') {
      throw new AppError('not_found', 'No pending Telegram session')
    }

    const pending = await getTelegramLoginPending(input.connectionId)
    if (!pending) {
      throw new AppError(
        'validation',
        'Login expired or was never started. Enter your phone and request a new code.',
      )
    }

    if (pending.phase === 'password' || (input.password && !input.code)) {
      if (!input.password) {
        return {
          status: 'pending' as const,
          needsPassword: true,
          hint: pending.passwordHint
            ? `This account has 2FA enabled. Hint: ${pending.passwordHint}`
            : 'This account has 2FA enabled. Enter your Telegram cloud password.',
        }
      }
      try {
        const signed = await telegramSignInWithPassword({
          session: pending.session,
          password: input.password,
        })
        await clearTelegramLoginPending(input.connectionId)
        await saveConnection({
          ...existing,
          status: 'connected',
          sessionRef: signed.session,
          displayName: signed.displayName || existing.displayName,
          connectedAt: nowIso(),
          updatedAt: nowIso(),
          lastError: undefined,
        })
        return {
          status: 'connected' as const,
          hint: 'Telegram session is live. Pick a group next.',
        }
      } catch (error) {
        const telegramCode =
          error instanceof AppError && typeof error.details?.telegramCode === 'string'
            ? error.details.telegramCode
            : undefined
        const asRpc = telegramCode ? { errorMessage: telegramCode } : error

        if (isTelegramSessionDead(asRpc)) {
          await clearTelegramLoginPending(input.connectionId)
          throw error instanceof AppError
            ? error
            : new AppError(
                'validation',
                friendlyTelegramLoginError(error, 'Telegram login session expired. Request a new code.'),
              )
        }
        // Wrong password: keep the user on 2FA with a clear hint (HTTP 200).
        if (isTelegramPasswordInvalid(asRpc)) {
          return {
            status: 'pending' as const,
            needsPassword: true,
            hint:
              error instanceof AppError
                ? error.message
                : friendlyTelegramLoginError(error, '2FA password failed'),
          }
        }
        throw error instanceof AppError
          ? error
          : new AppError('validation', friendlyTelegramLoginError(error, '2FA password failed'))
      }
    }

    if (!input.code?.trim()) {
      return {
        status: 'pending' as const,
        needsCode: true,
        hint: 'Enter the login code Telegram sent you.',
      }
    }

    try {
      const signed = await telegramSignInWithCode({
        phone: pending.phone,
        phoneCodeHash: pending.phoneCodeHash,
        session: pending.session,
        code: input.code.trim(),
      })

      if (!signed.ok) {
        await saveTelegramLoginPending(input.connectionId, {
          ...pending,
          session: signed.session,
          phase: 'password',
          ...(signed.passwordHint ? { passwordHint: signed.passwordHint } : {}),
        })
        return {
          status: 'pending' as const,
          needsPassword: true,
          hint: signed.passwordHint
            ? `Code accepted. Enter your Telegram 2FA password (hint: ${signed.passwordHint}).`
            : 'Code accepted. Enter your Telegram 2FA cloud password to finish.',
        }
      }

      await clearTelegramLoginPending(input.connectionId)
      await saveConnection({
        ...existing,
        status: 'connected',
        sessionRef: signed.session,
        displayName: signed.displayName || existing.displayName,
        connectedAt: nowIso(),
        updatedAt: nowIso(),
        lastError: undefined,
      })
      return {
        status: 'connected' as const,
        hint: 'Telegram session is live. Pick a group next.',
      }
    } catch (error) {
      if (isTelegramSessionDead(error)) {
        await clearTelegramLoginPending(input.connectionId)
      }
      throw error instanceof AppError
        ? error
        : new AppError('validation', friendlyTelegramLoginError(error, 'Login code failed'))
    }
  },

  async listGroups(workspaceId) {
    const connection = await getConnectionByChannel(workspaceId, 'telegram')
    if (!connection?.sessionRef || connection.status !== 'connected') return []
    const client = await telegramClientFromSession(connection.sessionRef)
    try {
      const dialogs = await client.getDialogs({ limit: 100 })
      return dialogs
        .filter((dialog) => Boolean(dialog.isGroup || dialog.isChannel))
        .map((dialog) => {
          const rawCount =
            typeof dialog.entity === 'object' &&
            dialog.entity &&
            'participantsCount' in dialog.entity
              ? Number((dialog.entity as { participantsCount?: number }).participantsCount ?? 0)
              : 0
          return {
            id: String(dialog.id ?? ''),
            name: dialog.title || dialog.name || String(dialog.id ?? 'Group'),
            // Never treat Telegram peer ids / negatives as member counts.
            memberCount: Number.isFinite(rawCount) && rawCount > 0 ? rawCount : 0,
            isAdmin: Boolean(
              dialog.entity &&
                'adminRights' in (dialog.entity as object) &&
                (dialog.entity as { adminRights?: unknown }).adminRights,
            ),
            channel: 'telegram' as const,
          }
        })
        .filter((row) => row.id.length > 0)
    } catch (error) {
      throw new AppError(
        'upstream',
        error instanceof Error ? error.message : 'Could not list Telegram groups',
      )
    } finally {
      try {
        await client.disconnect()
      } catch {
        // ignore
      }
    }
  },

  async getGroupInfo(workspaceId, groupId) {
    const connection = await getConnectionByChannel(workspaceId, 'telegram')
    if (!connection?.sessionRef || connection.status !== 'connected') {
      throw new AppError('channel_disconnected', 'Telegram is not connected yet')
    }
    const client = await telegramClientFromSession(connection.sessionRef)
    try {
      const entity = await client.getEntity(groupId)
      const memberCount = await resolveTelegramMemberCount(client, groupId)
      return {
        id: groupId,
        name: telegramEntityTitle(entity, groupId),
        description: '',
        ...(memberCount !== undefined ? { memberCount } : {}),
      }
    } catch (error) {
      if (error instanceof AppError) throw error
      throw new AppError(
        'upstream',
        error instanceof Error ? error.message : 'Could not load Telegram group info',
      )
    } finally {
      try {
        await client.disconnect()
      } catch {
        // ignore
      }
    }
  },

  async getParticipants(workspaceId, groupId) {
    const connection = await getConnectionByChannel(workspaceId, 'telegram')
    if (!connection?.sessionRef || connection.status !== 'connected') return []
    const client = await telegramClientFromSession(connection.sessionRef)
    try {
      const { listTelegramParticipants } = await import('@/lib/channels/telegram-sync')
      const rows = await listTelegramParticipants(client, groupId, { limit: 500 })
      return rows.map((row) => ({
        id: row.id,
        name: row.name,
        handle: row.handle,
        isAdmin: row.isAdmin,
      }))
    } catch (error) {
      throw new AppError(
        'upstream',
        error instanceof Error ? error.message : 'Could not list Telegram participants',
      )
    } finally {
      try {
        await client.disconnect()
      } catch {
        // ignore
      }
    }
  },

  async sendGroupMessage() {
    throw new AppError(
      'forbidden',
      'SignalRoom never posts in the group. Listen only — outreach is 1:1.',
    )
  },

  async sendDirectMessage(input) {
    const connection = await getConnectionByChannel(input.workspaceId, 'telegram')
    if (!connection?.sessionRef || connection.status !== 'connected') {
      throw new AppError('channel_disconnected', 'Telegram is not connected yet')
    }
    const { resolveTelegramDmPeer, friendlyTelegramDmError } = await import(
      '@/lib/channels/telegram-dm'
    )
    const client = await telegramClientFromSession(connection.sessionRef)
    try {
      const peer = await resolveTelegramDmPeer(client, input.to, {
        ...(input.groupId ? { groupId: input.groupId } : {}),
        ...(input.username ? { username: input.username } : {}),
        ...(input.accessHash ? { accessHash: input.accessHash } : {}),
        ...(input.groupMessageIds?.length
          ? { groupMessageIds: input.groupMessageIds }
          : {}),
      })
      const mediaUrl = input.mediaUrl?.trim()
      const result =
        input.mediaKind === 'video' && mediaUrl
          ? await client.sendFile(peer, {
              file: mediaUrl,
              caption: input.text.trim() || undefined,
              forceDocument: false,
            })
          : await client.sendMessage(peer, { message: input.text })
      return { externalId: String(result.id ?? createId('dm')) }
    } catch (error) {
      throw new AppError('upstream', friendlyTelegramDmError(error))
    } finally {
      try {
        await client.disconnect()
      } catch {
        // ignore
      }
    }
  },

  async verifyWebhook() {
    return true
  },

  async parseWebhook() {
    return null
  },
}

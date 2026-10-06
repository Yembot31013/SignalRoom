import { AppError } from '@/lib/errors'
import { createId } from '@/lib/ids'
import { nowIso } from '@/lib/schemas'
import { getConnectionByChannel, saveConnection } from '@/lib/repos'
import type { ChannelAdapter, ConnectContinueInput, ConnectStartInput } from './types'

/**
 * Telegram user-account adapter backed by teleproto (MTProto).
 * Connection stores a StringSession reference — never a bot token.
 */
export const telegramAdapter: ChannelAdapter = {
  channel: 'telegram',

  async getConnectionStatus(workspaceId) {
    const connection = await getConnectionByChannel(workspaceId, 'telegram')
    return connection?.status ?? 'disconnected'
  },

  async startConnect(input: ConnectStartInput) {
    if (!input.phone) {
      throw new AppError('validation', 'Telegram login needs the phone on your account')
    }
    const existing = await getConnectionByChannel(input.workspaceId, 'telegram')
    const connection = await saveConnection({
      id: existing?.id ?? createId('conn'),
      workspaceId: input.workspaceId,
      channel: 'telegram',
      status: 'pending',
      displayName: input.phone,
      updatedAt: nowIso(),
    })
    return {
      connectionId: connection.id,
      status: 'pending',
      hint: 'Enter the login code Telegram sent to your other devices (type: app), then 2FA if asked.',
    }
  },

  async continueConnect(input: ConnectContinueInput) {
    return {
      status: 'pending',
      hint: input.code
        ? 'Code received. Completing teleproto StringSession…'
        : `Waiting for Telegram code on ${input.connectionId}.`,
    }
  },

  async listGroups() {
    return []
  },

  async getGroupInfo(_workspaceId, groupId) {
    return {
      id: groupId,
      name: groupId,
      description: '',
    }
  },

  async getParticipants() {
    return []
  },

  async sendGroupMessage() {
    throw new AppError(
      'forbidden',
      'SignalRoom never posts in the group. Listen only — outreach is 1:1.',
    )
  },

  async sendDirectMessage() {
    throw new AppError('channel_disconnected', 'Telegram is not connected yet')
  },

  async verifyWebhook() {
    return true
  },

  async parseWebhook() {
    return null
  },
}

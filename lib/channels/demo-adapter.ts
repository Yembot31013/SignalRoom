import { createId } from '@/lib/ids'
import { nowIso, type Channel, type ChannelGroup, type ConnectionStatus } from '@/lib/schemas'
import { getConnectionByChannel, saveConnection } from '@/lib/repos'
import { AppError } from '@/lib/errors'
import type { ChannelAdapter, ConnectContinueInput, ConnectStartInput } from './types'

const DEMO_GROUPS: Record<Channel, ChannelGroup[]> = {
  whatsapp: [
    {
      id: 'wa-lagos-founders',
      name: 'Lagos Founders',
      memberCount: 248,
      isAdmin: false,
      channel: 'whatsapp',
    },
    {
      id: 'wa-ecommerce-africa',
      name: 'Ecommerce Africa',
      memberCount: 86,
      isAdmin: true,
      channel: 'whatsapp',
    },
  ],
  telegram: [
    {
      id: 'tg-logistics-nigeria',
      name: 'Logistics Nigeria',
      memberCount: 1240,
      isAdmin: false,
      channel: 'telegram',
    },
  ],
}

export function createDemoAwareAdapter(channel: Channel): ChannelAdapter {
  return {
    channel,
    async getConnectionStatus(workspaceId) {
      const connection = await getConnectionByChannel(workspaceId, channel)
      return connection?.status ?? 'disconnected'
    },
    async startConnect(input: ConnectStartInput) {
      if (channel === 'telegram' && !input.phone) {
        throw new AppError('validation', 'Telegram login needs the phone on your account')
      }
      const existing = await getConnectionByChannel(input.workspaceId, channel)
      const connection = await saveConnection({
        id: existing?.id ?? createId('conn'),
        workspaceId: input.workspaceId,
        channel,
        status: 'pending',
        displayName: input.phone,
        updatedAt: nowIso(),
      })
      return {
        connectionId: connection.id,
        status: 'pending' as ConnectionStatus,
        needsCode: channel === 'telegram',
        hint:
          channel === 'whatsapp'
            ? 'Scan the Wassender QR with the WhatsApp account that should sit in the group.'
            : 'Demo mode: enter any 5+ digit code to continue (no real Telegram SMS).',
      }
    },
    async continueConnect(input: ConnectContinueInput) {
      if (channel === 'telegram' && !input.code?.trim() && !input.password?.trim()) {
        return {
          status: 'pending' as ConnectionStatus,
          needsCode: true,
          hint: 'Enter the login code to finish connecting.',
        }
      }
      return { status: 'pending' as ConnectionStatus, hint: 'Waiting for confirmation…' }
    },
    async listGroups() {
      return DEMO_GROUPS[channel]
    },
    async getGroupInfo(_workspaceId, groupId) {
      const match = DEMO_GROUPS[channel].find((group) => group.id === groupId)
      return {
        id: groupId,
        name: match?.name ?? groupId,
        description:
          match?.name === 'Lagos Founders'
            ? 'Operators and founders trading notes on logistics, fleets, and last-mile delivery in Lagos.'
            : '',
        ...(match?.memberCount !== undefined ? { memberCount: match.memberCount } : {}),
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
      throw new AppError('channel_disconnected', 'Sending is not wired for this session yet')
    },
    async verifyWebhook() {
      return channel === 'telegram'
    },
    async parseWebhook() {
      return null
    },
  }
}

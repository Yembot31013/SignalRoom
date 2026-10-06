import { getKv } from '@/lib/kv'
import { keys } from '@/lib/repos/keys'
import { AppError } from '@/lib/errors'
import { createId } from '@/lib/ids'
import { getEnv } from '@/lib/env'
import { logger } from '@/lib/logger'
import { nowIso } from '@/lib/schemas'
import { getConnection, getConnectionByChannel, saveConnection } from '@/lib/repos'
import { whatsappWebhookUrl } from '@/lib/http/public-origin'
import {
  hasWassenderKey,
  listWassenderGroups,
  listWassenderSessions,
  updateWassenderWebhook,
} from '@/lib/channels/wassender-client'
import { parseWassenderWebhook, secretsMatch } from '@/lib/channels/wassender-parse'
import type { ChannelAdapter, ConnectContinueInput, ConnectStartInput } from './types'

async function rememberWebhookSecret(secret: string | undefined): Promise<void> {
  if (!secret) return
  await getKv().sadd(keys.wassenderWebhookSecrets(), secret)
}

async function storedWebhookSecrets(): Promise<string[]> {
  return getKv().smembers(keys.wassenderWebhookSecrets())
}

export const wassenderAdapter: ChannelAdapter = {
  channel: 'whatsapp',

  async getConnectionStatus(workspaceId) {
    const connection = await getConnectionByChannel(workspaceId, 'whatsapp')
    return connection?.status ?? 'disconnected'
  },

  async startConnect(input: ConnectStartInput) {
    if (!hasWassenderKey()) {
      throw new AppError(
        'channel_disconnected',
        'Add WASSENDER_API_KEY from Wasender. Leave webhook URL out of env — it is always /api/webhooks/whatsapp on this app.',
      )
    }
    const webhookUrl = whatsappWebhookUrl()
    const sessions = await listWassenderSessions().catch((error: unknown) => {
      logger.warn('wassender.connect', 'could not list sessions', {
        error: error instanceof Error ? error.message : 'unknown',
      })
      return []
    })
    const session = sessions[0]
    let webhookSecret = getEnv().WASSENDER_WEBHOOK_SECRET
    if (session && webhookUrl) {
      try {
        const updated = await updateWassenderWebhook(session.id, webhookUrl)
        webhookSecret = updated?.webhook_secret ?? webhookSecret
      } catch (error) {
        logger.warn('wassender.connect', 'could not auto-set webhook; paste the URL in Wasender', {
          error: error instanceof Error ? error.message : 'unknown',
        })
      }
    }
    await rememberWebhookSecret(webhookSecret)
    const existing = await getConnectionByChannel(input.workspaceId, 'whatsapp')
    const connected = session?.status?.toLowerCase() === 'connected'
    const connection = await saveConnection({
      id: existing?.id ?? createId('conn'),
      workspaceId: input.workspaceId,
      channel: 'whatsapp',
      status: connected ? 'connected' : 'pending',
      displayName: session?.phone_number ?? session?.name,
      externalAccountId: session ? String(session.id) : undefined,
      sessionRef: webhookSecret,
      connectedAt: connected ? nowIso() : existing?.connectedAt,
      updatedAt: nowIso(),
    })
    const hint = webhookUrl
      ? connected
        ? `WhatsApp is connected. Inbound events go to ${webhookUrl}`
        : `Finish QR in Wasender if needed. Webhook URL: ${webhookUrl}`
      : 'Deploy on Vercel or set APP_URL to a public https origin. Webhook path is /api/webhooks/whatsapp.'
    return {
      connectionId: connection.id,
      status: connection.status,
      hint,
    }
  },

  async continueConnect(input: ConnectContinueInput) {
    const existing = await getConnection(input.connectionId)
    if (!existing) throw new AppError('not_found', 'No pending WhatsApp session')
    const sessions = await listWassenderSessions().catch(() => [])
    const live = sessions.find((session) => String(session.id) === existing.externalAccountId) ?? sessions[0]
    const connected = live?.status?.toLowerCase() === 'connected'
    const saved = await saveConnection({
      ...existing,
      status: connected ? 'connected' : existing.status,
      connectedAt: connected ? nowIso() : existing.connectedAt,
      updatedAt: nowIso(),
    })
    return {
      status: saved.status,
      hint: connected
        ? 'WhatsApp session is live.'
        : 'Still waiting on Wasender. Finish QR in the dashboard, then click Continue.',
    }
  },

  async listGroups() {
    const groups = await listWassenderGroups()
    return groups.map((group) => ({
      id: group.jid,
      name: group.name,
      memberCount: 0,
      isAdmin: false,
      channel: 'whatsapp' as const,
    }))
  },

  async getParticipants() {
    return []
  },

  async sendGroupMessage() {
    throw new AppError('channel_disconnected', 'WhatsApp group send is not wired yet')
  },

  async sendDirectMessage() {
    throw new AppError('channel_disconnected', 'WhatsApp DM send is not wired yet')
  },

  async verifyWebhook(headers) {
    const signature = headers.get('x-webhook-signature') ?? ''
    const envSecret = getEnv().WASSENDER_WEBHOOK_SECRET
    if (envSecret && secretsMatch(signature, envSecret)) return true
    const stored = await storedWebhookSecrets()
    return stored.some((secret) => secretsMatch(signature, secret))
  },

  async parseWebhook(payload) {
    return parseWassenderWebhook(payload)
  },
}

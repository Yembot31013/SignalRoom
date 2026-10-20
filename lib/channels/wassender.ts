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
  getWassenderGroupMetadata,
  getWassenderGroupParticipants,
  getWassenderLiveStatus,
  hasWassenderKey,
  isWassenderConnected,
  listWassenderGroups,
  listWassenderSessions,
  sendWassenderTextMessage,
  sendWassenderVideoMessage,
  tryArchiveWassenderChat,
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

async function syncLocalConnection(
  workspaceId: string,
  connected: boolean,
  displayName?: string,
): Promise<void> {
  const existing = await getConnectionByChannel(workspaceId, 'whatsapp')
  const secret = getEnv().WASSENDER_WEBHOOK_SECRET
  await rememberWebhookSecret(secret)
  await saveConnection({
    id: existing?.id ?? createId('conn'),
    workspaceId,
    channel: 'whatsapp',
    status: connected ? 'connected' : existing?.status === 'pending' ? 'pending' : 'disconnected',
    displayName: displayName ?? existing?.displayName,
    externalAccountId: existing?.externalAccountId,
    sessionRef: secret ?? existing?.sessionRef,
    connectedAt: connected ? (existing?.connectedAt ?? nowIso()) : existing?.connectedAt,
    updatedAt: nowIso(),
  })
}

export const wassenderAdapter: ChannelAdapter = {
  channel: 'whatsapp',

  async getConnectionStatus(workspaceId) {
    if (!hasWassenderKey()) {
      const connection = await getConnectionByChannel(workspaceId, 'whatsapp')
      return connection?.status ?? 'disconnected'
    }
    try {
      const live = await getWassenderLiveStatus()
      const connected = isWassenderConnected(live)
      await syncLocalConnection(workspaceId, connected)
      return connected ? 'connected' : live === 'connecting' || live === 'need_scan' || live === 'need_passkey'
        ? 'pending'
        : 'disconnected'
    } catch (error) {
      logger.warn('wassender.status', 'live status failed; falling back to stored connection', {
        error: error instanceof Error ? error.message : 'unknown',
      })
      const connection = await getConnectionByChannel(workspaceId, 'whatsapp')
      return connection?.status ?? 'disconnected'
    }
  },

  async startConnect(input: ConnectStartInput) {
    if (!hasWassenderKey()) {
      throw new AppError(
        'channel_disconnected',
        'Add WASSENDER_API_KEY from Wasender (session key icon). Leave webhook URL out of env — it is always /api/webhooks/whatsapp on this app.',
      )
    }
    const webhookUrl = whatsappWebhookUrl()
    const live = await getWassenderLiveStatus().catch(() => 'unknown' as const)
    const connected = isWassenderConnected(live)

    // Personal-access-token endpoints are optional; session key is enough for status + groups.
    const sessions = await listWassenderSessions().catch(() => [])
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
    const connection = await saveConnection({
      id: existing?.id ?? createId('conn'),
      workspaceId: input.workspaceId,
      channel: 'whatsapp',
      status: connected ? 'connected' : 'pending',
      displayName: session?.phone_number ?? session?.name ?? existing?.displayName,
      externalAccountId: session ? String(session.id) : existing?.externalAccountId,
      sessionRef: webhookSecret,
      connectedAt: connected ? nowIso() : existing?.connectedAt,
      updatedAt: nowIso(),
    })
    const hint = connected
      ? 'WhatsApp session is already live. Groups are ready.'
      : 'Finish QR in Wasender if needed, then continue to pick a group.'
    return {
      connectionId: connection.id,
      status: connection.status,
      hint,
    }
  },

  async continueConnect(input: ConnectContinueInput) {
    const existing = await getConnection(input.connectionId)
    if (!existing) throw new AppError('not_found', 'No pending WhatsApp session')
    const live = await getWassenderLiveStatus().catch(() => 'unknown' as const)
    const connected = isWassenderConnected(live)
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
        : 'Still waiting on Wasender. Finish QR in the dashboard, then continue.',
    }
  },

  async listGroups() {
    const groups = await listWassenderGroups()
    return groups.map((group) => ({
      id: group.jid,
      name: group.name,
      memberCount: group.memberCount ?? 0,
      isAdmin: false,
      channel: 'whatsapp' as const,
      ...(group.avatarUrl ? { avatarUrl: group.avatarUrl } : {}),
    }))
  },

  async getGroupInfo(_workspaceId, groupId) {
    const meta = await getWassenderGroupMetadata(groupId)
    return {
      id: meta.jid,
      name: meta.name,
      description: meta.description,
      ...(meta.owner ? { owner: meta.owner } : {}),
      ...(meta.memberCount !== undefined ? { memberCount: meta.memberCount } : {}),
      ...(meta.createdAt ? { createdAt: meta.createdAt } : {}),
    }
  },

  async getParticipants(_workspaceId, groupId) {
    const participants = await getWassenderGroupParticipants(groupId)
    return participants.map((participant) => ({
      id: participant.id,
      name: participant.jid ?? participant.id,
      handle: participant.jid ?? participant.id,
      isAdmin: participant.isAdmin,
    }))
  },

  async sendGroupMessage() {
    throw new AppError(
      'forbidden',
      'SignalRoom never posts in the group. Listen only — outreach is 1:1.',
    )
  },

  async sendDirectMessage(input) {
    if (!hasWassenderKey()) {
      throw new AppError(
        'channel_disconnected',
        'Add WASSENDER_API_KEY so SignalRoom can send WhatsApp DMs.',
      )
    }
    const live = await getWassenderLiveStatus().catch(() => 'unknown' as const)
    if (!isWassenderConnected(live)) {
      throw new AppError(
        'channel_disconnected',
        'WhatsApp session is not connected in Wasender. Re-scan QR before sending.',
      )
    }
    const result =
      input.mediaKind === 'video' && input.mediaUrl?.trim()
        ? await sendWassenderVideoMessage({
            to: input.to,
            videoUrl: input.mediaUrl.trim(),
            ...(input.text.trim() ? { caption: input.text.trim() } : {}),
          })
        : await sendWassenderTextMessage({ to: input.to, text: input.text })
    // Soft: pull outreach threads out of the phone’s main chat list when the API allows it.
    void tryArchiveWassenderChat(input.to).catch(() => undefined)
    return {
      externalId: result.externalId,
      ...(result.alternateIds?.length ? { alternateIds: result.alternateIds } : {}),
    }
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

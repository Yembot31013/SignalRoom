import { AppError } from '@/lib/errors'
import { nowIso } from '@/lib/schemas'
import { getConnection, getConnectionByChannel, saveConnection } from '@/lib/repos'
import { getEnv } from '@/lib/env'
import { createDemoAwareAdapter } from './demo-adapter'
import { registerChannelAdapter } from './registry'
import { telegramAdapter } from './telegram'
import { wassenderAdapter } from './wassender'
import type { ChannelAdapter, ConnectContinueInput } from './types'

function withPersistedConnect(base: ChannelAdapter): ChannelAdapter {
  return {
    ...base,
    async continueConnect(input: ConnectContinueInput) {
      const existing = await getConnection(input.connectionId)
      if (!existing) {
        throw new AppError('not_found', 'No pending channel session')
      }
      // Let the base adapter gate incomplete Telegram logins (needs code / password).
      const gated = await base.continueConnect(input)
      if (gated.needsCode || gated.needsPassword) return gated
      if (gated.status === 'connected') return gated
      await saveConnection({
        ...existing,
        status: 'connected',
        connectedAt: nowIso(),
        updatedAt: nowIso(),
      })
      return {
        status: 'connected',
        hint: `${base.channel === 'whatsapp' ? 'WhatsApp' : 'Telegram'} session is live.`,
      }
    },
    async listGroups(workspaceId) {
      const connection = await getConnectionByChannel(workspaceId, base.channel)
      if (connection?.status !== 'connected') return []
      return base.listGroups(workspaceId)
    },
  }
}

let registered = false

export function ensureChannelAdapters(): void {
  if (registered) return
  const env = getEnv()
  if (env.WASSENDER_API_KEY) {
    registerChannelAdapter(wassenderAdapter)
  } else {
    registerChannelAdapter(withPersistedConnect(createDemoAwareAdapter('whatsapp')))
  }
  if (env.TELEGRAM_API_ID && env.TELEGRAM_API_HASH) {
    registerChannelAdapter(telegramAdapter)
  } else {
    registerChannelAdapter(withPersistedConnect(createDemoAwareAdapter('telegram')))
  }
  registered = true
}

export { getChannelAdapter, listRegisteredChannels, registerChannelAdapter } from './registry'
export type { ChannelAdapter } from './types'

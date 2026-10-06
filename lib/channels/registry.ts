import { AppError } from '@/lib/errors'
import type { Channel } from '@/lib/schemas'
import type { ChannelAdapter } from './types'

const adapters = new Map<Channel, ChannelAdapter>()

export function registerChannelAdapter(adapter: ChannelAdapter): void {
  adapters.set(adapter.channel, adapter)
}

export function getChannelAdapter(channel: Channel): ChannelAdapter {
  const adapter = adapters.get(channel)
  if (!adapter) {
    throw new AppError('internal', `No adapter registered for ${channel}`)
  }
  return adapter
}

export function listRegisteredChannels(): Channel[] {
  return [...adapters.keys()]
}

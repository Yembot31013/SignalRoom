import { getKv } from '@/lib/kv'
import {
  channelConnectionSchema,
  type Channel,
  type ChannelConnection,
} from '@/lib/schemas'
import { keys } from './keys'
import { parseStored } from './parse'

export async function getConnection(id: string): Promise<ChannelConnection | null> {
  const raw = await getKv().get(keys.connection(id))
  if (raw === null) return null
  return parseStored(channelConnectionSchema, raw, 'connection')
}

export async function getConnectionByChannel(
  workspaceId: string,
  channel: Channel,
): Promise<ChannelConnection | null> {
  const id = await getKv().get(keys.connectionByChannel(workspaceId, channel))
  if (typeof id !== 'string') return null
  const raw = await getKv().get(keys.connection(id))
  if (raw === null) return null
  return parseStored(channelConnectionSchema, raw, 'connection')
}

export async function listConnections(workspaceId: string): Promise<ChannelConnection[]> {
  const ids = await getKv().smembers(keys.workspaceConnections(workspaceId))
  const connections: ChannelConnection[] = []
  for (const id of ids) {
    const raw = await getKv().get(keys.connection(id))
    if (raw === null) continue
    connections.push(parseStored(channelConnectionSchema, raw, 'connection'))
  }
  return connections
}

export async function saveConnection(
  connection: ChannelConnection,
): Promise<ChannelConnection> {
  const next = channelConnectionSchema.parse(connection)
  const kv = getKv()
  await kv.set(keys.connection(next.id), next)
  await kv.set(keys.connectionByChannel(next.workspaceId, next.channel), next.id)
  await kv.sadd(keys.workspaceConnections(next.workspaceId), next.id)
  return next
}

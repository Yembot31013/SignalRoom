import { getKv } from '@/lib/kv'
import { conversationSchema, type Conversation } from '@/lib/schemas'
import { keys } from './keys'
import { getListener } from './listener-repo'
import { parseStored } from './parse'

export async function getConversation(listenerId: string): Promise<Conversation | null> {
  const raw = await getKv().get(keys.listenerConversation(listenerId))
  if (raw === null) return null
  return parseStored(conversationSchema, raw, 'conversation')
}

export async function saveConversation(conversation: Conversation): Promise<Conversation> {
  const next = conversationSchema.parse(conversation)
  // Avoid resurrecting chat after the listener was deleted mid-stream.
  if (!(await getListener(next.listenerId))) return next
  await getKv().set(keys.listenerConversation(next.listenerId), next)
  return next
}

export async function setActiveStreamId(
  listenerId: string,
  workspaceId: string,
  activeStreamId: string | null,
): Promise<void> {
  if (!(await getListener(listenerId))) return
  const existing = await getConversation(listenerId)
  const next: Conversation = {
    id: existing?.id ?? `conv_${listenerId}`,
    workspaceId,
    listenerId,
    activeStreamId,
    messages: existing?.messages ?? [],
    updatedAt: new Date().toISOString(),
  }
  await saveConversation(next)
}

import {
  convertToModelMessages,
  generateId,
  isStepCount,
  streamText,
  toUIMessageStream,
  type UIMessage,
} from 'ai'
import { LISTENER_KICKOFF_MAX_STEPS } from '@/lib/agent/step-limits'
import { hasAnyAiKey, resolveLanguageModel, resolveWorkspaceModelId } from '@/lib/ai/provider'
import { isKickoffUserMessage } from '@/lib/agent/kickoff'
import { buildListenerInstructions } from '@/lib/agent/prompt'
import { createSdkTools } from '@/lib/agent/sdk-tools'
import { getKv } from '@/lib/kv'
import { logger } from '@/lib/logger'
import { keys } from '@/lib/repos/keys'
import {
  getConversation,
  getListener,
  getTargetingScope,
  getWorkspace,
  saveConversation,
} from '@/lib/repos'
import { nowIso } from '@/lib/schemas'

export function kickoffLockKey(listenerId: string): string {
  return `${keys.listenerConversation(listenerId)}:kickoff-lock`
}

/** Acquire exclusive kickoff turn (client stream or background). */
export async function tryAcquireKickoffLock(listenerId: string): Promise<boolean> {
  return getKv().set(kickoffLockKey(listenerId), '1', { nx: true, ex: 120 })
}

export async function releaseKickoffLock(listenerId: string): Promise<void> {
  await getKv().del(kickoffLockKey(listenerId)).catch(() => undefined)
}

export function conversationNeedsKickoffReply(messages: unknown[]): boolean {
  if (messages.length !== 1) return false
  const first = messages[0]
  if (!first || typeof first !== 'object') return false
  return isKickoffUserMessage(first as { id?: string; role?: string })
}

/**
 * If the conversation is still only the operator kickoff brief, run one agent turn
 * (tools + reply) and persist it. Safe to call from launch `after()` or page hydrate.
 */
export async function ensureListenerKickoffReply(
  listenerId: string,
): Promise<'done' | 'skipped' | 'busy' | 'failed'> {
  if (!hasAnyAiKey()) return 'skipped'

  const listener = await getListener(listenerId)
  if (!listener) return 'skipped'
  const workspace = await getWorkspace(listener.workspaceId)
  if (!workspace) return 'skipped'

  const conversation = await getConversation(listenerId)
  const messages = (Array.isArray(conversation?.messages) ? conversation.messages : []) as UIMessage[]
  if (!conversationNeedsKickoffReply(messages)) return 'skipped'

  const locked = await tryAcquireKickoffLock(listenerId)
  if (!locked) return 'busy'

  try {
    const latest = await getConversation(listenerId)
    const latestMessages = (Array.isArray(latest?.messages) ? latest.messages : []) as UIMessage[]
    if (!conversationNeedsKickoffReply(latestMessages)) return 'skipped'

    const targeting = listener.targetingScopeId
      ? await getTargetingScope(listener.targetingScopeId)
      : null
    const tools = createSdkTools({ workspaceId: workspace.id, listenerId: listener.id })
    const model = resolveLanguageModel(
      resolveWorkspaceModelId({ workspace, listener }),
    )

    const result = streamText({
      model,
      instructions: await buildListenerInstructions(
        workspace,
        listener.groupName ?? listener.name,
        {
          listener,
          targeting,
        },
      ),
      messages: await convertToModelMessages(latestMessages),
      tools,
      stopWhen: isStepCount(LISTENER_KICKOFF_MAX_STEPS),
    })

    const uiStream = toUIMessageStream({
      stream: result.stream,
      tools,
      originalMessages: latestMessages,
      generateMessageId: generateId,
      onEnd: async ({ messages: nextMessages }) => {
        await saveConversation({
          id: latest?.id ?? `conv_${listener.id}`,
          workspaceId: listener.workspaceId,
          listenerId: listener.id,
          activeStreamId: null,
          messages: nextMessages,
          updatedAt: nowIso(),
        })
      },
    })

    const reader = uiStream.getReader()
    while (true) {
      const { done } = await reader.read()
      if (done) break
    }

    logger.info('agent.kickoff', 'background kickoff reply saved', { listenerId })
    return 'done'
  } catch (error) {
    logger.warn('agent.kickoff', 'background kickoff failed', {
      listenerId,
      error: error instanceof Error ? error.message : 'unknown',
    })
    return 'failed'
  } finally {
    await releaseKickoffLock(listenerId)
  }
}

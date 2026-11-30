import { isStepCount } from 'ai'
import {
  LISTENER_AGENT_MAX_STEPS,
} from '@/lib/agent/step-limits'
import {
  convertToModelMessages,
  createUIMessageStreamResponse,
  generateId,
  streamText,
  toUIMessageStream,
  type UIMessage,
} from 'ai'
import { after } from 'next/server'
import { requireUserId } from '@/lib/auth/session'
import { hasAnyAiKey, resolveLanguageModel, resolveWorkspaceModelId } from '@/lib/ai/provider'
import { buildListenerKickoffMessage } from '@/lib/agent/kickoff'
import {
  conversationNeedsKickoffReply,
  releaseKickoffLock,
  tryAcquireKickoffLock,
} from '@/lib/agent/run-kickoff'
import { buildListenerInstructions } from '@/lib/agent/prompt'
import { createSdkTools } from '@/lib/agent/sdk-tools'
import { errorResponse } from '@/lib/errors'
import { getEnv } from '@/lib/env'
import { logger } from '@/lib/logger'
import {
  getConversation,
  getTargetingScope,
  requireListener,
  requireWorkspace,
  saveConversation,
  setActiveStreamId,
} from '@/lib/repos'
import { nowIso } from '@/lib/schemas'
import { createAgentStreamContext } from '@/lib/streams/resumable'

export const maxDuration = 60

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> },
): Promise<Response> {
  try {
    await requireUserId()
    const { id } = await context.params
    const listener = await requireListener(id)
    const conversation = await getConversation(id)
    const rawMessages = Array.isArray(conversation?.messages) ? conversation.messages : []
    const targeting = listener.targetingScopeId
      ? await getTargetingScope(listener.targetingScopeId)
      : null
    // Legacy seeds stored kickoff as assistant — rebuild as a short operator (user) brief.
    const messages = rawMessages.map((message) => {
      if (
        message &&
        typeof message === 'object' &&
        'id' in message &&
        'role' in message &&
        typeof message.id === 'string' &&
        message.id.startsWith('kickoff_') &&
        message.role === 'assistant'
      ) {
        return buildListenerKickoffMessage({ listener, targeting })
      }
      return message
    })
    if (
      conversation &&
      messages.length > 0 &&
      JSON.stringify(messages) !== JSON.stringify(rawMessages)
    ) {
      await saveConversation({
        ...conversation,
        workspaceId: listener.workspaceId,
        listenerId: listener.id,
        messages,
        updatedAt: nowIso(),
      })
    }
    // Page owns streaming when open — do not start a competing background turn here.
    const needsKickoff = conversationNeedsKickoffReply(messages)
    return Response.json({
      success: true,
      data: {
        messages,
        activeStreamId: conversation?.activeStreamId ?? null,
        needsKickoff,
      },
      error: null,
    })
  } catch (error) {
    return errorResponse(error)
  }
}

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
): Promise<Response> {
  try {
    await requireUserId()
    const { id } = await context.params
    const listener = await requireListener(id)
    const workspace = await requireWorkspace(listener.workspaceId)

    if (!hasAnyAiKey()) {
      return Response.json(
        {
          success: false,
          data: null,
          error:
            'Add GOOGLE_GENERATIVE_AI_API_KEY (recommended), OPENAI_API_KEY, and/or ANTHROPIC_API_KEY to enable the agent.',
          code: 'upstream',
        },
        { status: 503 },
      )
    }

    const body: unknown = await request.json()
    const messages = readMessages(body)
    const model = resolveLanguageModel(
      resolveWorkspaceModelId({ workspace, listener }),
    )
    const existing = await getConversation(listener.id)
    const targeting = listener.targetingScopeId
      ? await getTargetingScope(listener.targetingScopeId)
      : null
    const tools = createSdkTools({ workspaceId: workspace.id, listenerId: listener.id })

    const isKickoffTurn = conversationNeedsKickoffReply(messages)
    let kickoffLocked = false
    if (isKickoffTurn) {
      kickoffLocked = await tryAcquireKickoffLock(listener.id)
      if (!kickoffLocked) {
        return Response.json(
          {
            success: false,
            data: null,
            error: 'Kickoff is already running. Refresh in a moment.',
            code: 'conflict',
          },
          { status: 409 },
        )
      }
    }

    try {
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
        messages: await convertToModelMessages(messages),
        tools,
        stopWhen: isStepCount(LISTENER_AGENT_MAX_STEPS),
      })

      return createUIMessageStreamResponse({
        stream: toUIMessageStream({
          stream: result.stream,
          tools,
          originalMessages: messages,
          generateMessageId: generateId,
          onEnd: async ({ messages: nextMessages }) => {
            try {
              await saveConversation({
                id: existing?.id ?? `conv_${listener.id}`,
                workspaceId: listener.workspaceId,
                listenerId: listener.id,
                activeStreamId: null,
                messages: nextMessages,
                updatedAt: nowIso(),
              })
            } finally {
              if (kickoffLocked) await releaseKickoffLock(listener.id)
            }
          },
        }),
        async consumeSseStream({ stream }) {
          const env = getEnv()
          if (!env.UPSTASH_REDIS_REST_URL || !env.UPSTASH_REDIS_REST_TOKEN) {
            return
          }
          const streamId = generateId()
          const streamContext = createAgentStreamContext(after)
          await streamContext.createNewResumableStream(streamId, () => stream)
          await setActiveStreamId(listener.id, listener.workspaceId, streamId)
          logger.info('agent.run', 'started resumable stream', { listenerId: listener.id, streamId })
        },
      })
    } catch (error) {
      if (kickoffLocked) await releaseKickoffLock(listener.id)
      throw error
    }
  } catch (error) {
    logger.error('agent.run', 'failed to start agent run', {
      error: error instanceof Error ? error.message : 'unknown',
    })
    return errorResponse(error)
  }
}

function readMessages(body: unknown): UIMessage[] {
  if (typeof body !== 'object' || body === null || !('messages' in body)) {
    return []
  }
  if (!Array.isArray(body.messages)) {
    return []
  }
  return body.messages.filter(isUiMessage)
}

function isUiMessage(value: unknown): value is UIMessage {
  if (typeof value !== 'object' || value === null) return false
  if (!('id' in value) || !('role' in value)) return false
  return typeof value.id === 'string' && typeof value.role === 'string'
}

import { createResumableStreamContext } from 'resumable-stream'
import { after } from 'next/server'
import { requireUserId } from '@/lib/auth/session'
import { errorResponse } from '@/lib/errors'
import { getEnv } from '@/lib/env'
import { getConversation, requireListener } from '@/lib/repos'

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> },
): Promise<Response> {
  try {
    await requireUserId()
    const { id } = await context.params
    await requireListener(id)
    const conversation = await getConversation(id)
    const streamId = conversation?.activeStreamId
    const env = getEnv()
    if (!streamId || !env.UPSTASH_REDIS_REST_URL || !env.UPSTASH_REDIS_REST_TOKEN) {
      return new Response(null, { status: 204 })
    }
    const streamContext = createResumableStreamContext({ waitUntil: after })
    const resumed = await streamContext.resumeExistingStream(streamId)
    if (!resumed) {
      return new Response(null, { status: 204 })
    }
    return new Response(resumed, {
      headers: {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache, no-transform',
      },
    })
  } catch (error) {
    return errorResponse(error)
  }
}

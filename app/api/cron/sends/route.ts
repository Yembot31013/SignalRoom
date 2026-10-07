import { errorResponse, ok } from '@/lib/errors'
import { flushDueSends } from '@/lib/schedule/flush-due-sends'

/**
 * Safety net: flush orphan queued sends (no workflow) and start workflows
 * for quiet threads that never got one. Primary path is outreachLeadWorkflow.
 * Secure with CRON_SECRET (Authorization: Bearer …) when set.
 */
export async function GET(request: Request): Promise<Response> {
  try {
    const secret = process.env.CRON_SECRET?.trim()
    if (secret) {
      const auth = request.headers.get('authorization') || ''
      if (auth !== `Bearer ${secret}`) {
        return new Response('Unauthorized', { status: 401 })
      }
    }
    const result = await flushDueSends(50)
    return ok(result)
  } catch (error) {
    return errorResponse(error)
  }
}

export async function POST(request: Request): Promise<Response> {
  return GET(request)
}

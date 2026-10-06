import { requireUserId } from '@/lib/auth/session'
import { AppError, errorResponse, ok } from '@/lib/errors'
import { getKv } from '@/lib/kv'
import { onboardingStartSchema } from '@/lib/onboarding/schema'
import { generateWorkspaceFromUrl } from '@/lib/onboarding/run'
import { keys } from '@/lib/repos/keys'

export const maxDuration = 180

const ONBOARDING_DAILY_CAP = 8

async function assertOnboardingBudget(userId: string): Promise<void> {
  const now = new Date()
  const day = `${now.getUTCFullYear()}${String(now.getUTCMonth() + 1).padStart(2, '0')}${String(now.getUTCDate()).padStart(2, '0')}`
  const key = keys.rateWindow(`onboarding:${userId}`, day)
  const kv = getKv()
  const count = await kv.incr(key)
  if (count === 1) await kv.expire(key, 60 * 60 * 26)
  if (count > ONBOARDING_DAILY_CAP) {
    throw new AppError(
      'rate_limited',
      'Too many workspace generations today. Try again tomorrow.',
    )
  }
}

export async function POST(request: Request): Promise<Response> {
  try {
    const userId = await requireUserId()
    await assertOnboardingBudget(userId)
    const body: unknown = await request.json()
    const parsed = onboardingStartSchema.safeParse(body)
    if (!parsed.success) {
      return Response.json(
        { success: false, data: null, error: 'Enter a valid website URL.', code: 'validation' },
        { status: 400 },
      )
    }

    const encoder = new TextEncoder()
    const stream = new ReadableStream({
      async start(controller) {
        try {
          for await (const event of generateWorkspaceFromUrl(userId, parsed.data.websiteUrl)) {
            controller.enqueue(encoder.encode(`data: ${JSON.stringify(event)}\n\n`))
          }
        } catch (error) {
          controller.enqueue(
            encoder.encode(
              `data: ${JSON.stringify({
                kind: 'error',
                message: error instanceof Error ? error.message : 'Onboarding failed.',
              })}\n\n`,
            ),
          )
        } finally {
          controller.close()
        }
      },
    })

    return new Response(stream, {
      headers: {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache, no-transform',
      },
    })
  } catch (error) {
    return errorResponse(error)
  }
}

export async function GET(): Promise<Response> {
  return ok({ ok: true })
}

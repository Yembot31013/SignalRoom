export type ErrorCode =
  | 'unauthorized'
  | 'forbidden'
  | 'not_found'
  | 'validation'
  | 'conflict'
  | 'rate_limited'
  | 'channel_disconnected'
  | 'safety_blocked'
  | 'upstream'
  | 'internal'

export class AppError extends Error {
  readonly code: ErrorCode
  readonly status: number
  readonly details: Record<string, unknown> | undefined

  constructor(
    code: ErrorCode,
    message: string,
    options?: { status?: number; details?: Record<string, unknown>; cause?: unknown },
  ) {
    if (options?.cause !== undefined) {
      super(message, { cause: options.cause })
    } else {
      super(message)
    }
    this.name = 'AppError'
    this.code = code
    this.status = options?.status ?? statusForCode(code)
    this.details = options?.details
  }
}

function statusForCode(code: ErrorCode): number {
  switch (code) {
    case 'unauthorized':
      return 401
    case 'forbidden':
      return 403
    case 'not_found':
      return 404
    case 'validation':
      return 400
    case 'conflict':
      return 409
    case 'rate_limited':
      return 429
    case 'channel_disconnected':
      return 409
    case 'safety_blocked':
      return 422
    case 'upstream':
      return 502
    case 'internal':
      return 500
  }
}

export function errorResponse(error: unknown): Response {
  if (error instanceof AppError) {
    return Response.json(
      {
        success: false,
        data: null,
        error: error.message,
        code: error.code,
        details: error.details ?? null,
      },
      { status: error.status },
    )
  }
  return Response.json(
    {
      success: false,
      data: null,
      error: 'Something went wrong. Try again.',
      code: 'internal',
      details: null,
    },
    { status: 500 },
  )
}

export function ok<T>(data: T, meta?: Record<string, unknown>): Response {
  return Response.json({
    success: true,
    data,
    error: null,
    ...(meta ? { meta } : {}),
  })
}

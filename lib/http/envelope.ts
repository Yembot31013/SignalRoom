export type ApiEnvelope<T> = {
  success: boolean
  data: T | null
  error: string | null
}

export function readApiEnvelope(payload: unknown): ApiEnvelope<unknown> | null {
  if (typeof payload !== 'object' || payload === null) return null
  if (!('success' in payload) || typeof payload.success !== 'boolean') return null
  const data = 'data' in payload ? payload.data : null
  const error = 'error' in payload && typeof payload.error === 'string' ? payload.error : null
  return { success: payload.success, data, error }
}

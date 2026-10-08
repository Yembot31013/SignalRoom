type LogLevel = 'debug' | 'info' | 'warn' | 'error'

function emit(
  level: LogLevel,
  scope: string,
  message: string,
  meta?: Record<string, unknown>,
): void {
  const entry = {
    ts: new Date().toISOString(),
    level,
    scope,
    message,
    ...meta,
  }
  const line = JSON.stringify(entry)
  if (level === 'error') {
    console.error(line)
  } else if (level === 'warn') {
    console.warn(line)
  } else {
    console.log(line)
  }
}

function debugEnabled(): boolean {
  return process.env.LOG_DEBUG === '1' || process.env.LOG_LEVEL === 'debug'
}

export const logger = {
  /** High-volume paths (webhook backfill, upserts) — off unless LOG_DEBUG=1. */
  debug: (scope: string, message: string, meta?: Record<string, unknown>) => {
    if (!debugEnabled()) return
    emit('debug', scope, message, meta)
  },
  info: (scope: string, message: string, meta?: Record<string, unknown>) =>
    emit('info', scope, message, meta),
  warn: (scope: string, message: string, meta?: Record<string, unknown>) =>
    emit('warn', scope, message, meta),
  error: (scope: string, message: string, meta?: Record<string, unknown>) =>
    emit('error', scope, message, meta),
}

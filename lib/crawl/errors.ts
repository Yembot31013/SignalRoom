import { AppError } from '@/lib/errors'

export type CrawlFailureKind =
  | 'not_found'
  | 'blocked'
  | 'rate_limited'
  | 'timeout'
  | 'unreachable'
  | 'not_html'
  | 'server_error'
  | 'unknown'

const FAILURE_KINDS = new Set<CrawlFailureKind>([
  'not_found',
  'blocked',
  'rate_limited',
  'timeout',
  'unreachable',
  'not_html',
  'server_error',
  'unknown',
])

export function messageForHttpStatus(status: number, url: string): { kind: CrawlFailureKind; message: string } {
  const host = safeHost(url)
  if (status === 404 || status === 410) {
    return {
      kind: 'not_found',
      message: `Nothing found at ${host} (${status}). Check the URL — that page may have moved or never existed.`,
    }
  }
  if (status === 401 || status === 403) {
    return {
      kind: 'blocked',
      message: `${host} blocked the crawl (${status}). The site may require login or is rejecting bots. Try a public homepage URL.`,
    }
  }
  if (status === 429) {
    return {
      kind: 'rate_limited',
      message: `${host} asked us to slow down (429). Wait a minute and try again.`,
    }
  }
  if (status === 451) {
    return {
      kind: 'blocked',
      message: `${host} is unavailable for legal reasons (451). Pick another public product URL.`,
    }
  }
  if (status === 502 || status === 503 || status === 504) {
    return {
      kind: 'server_error',
      message: `${host} is having trouble right now (${status}). Try again in a bit.`,
    }
  }
  if (status >= 500) {
    return {
      kind: 'server_error',
      message: `${host} returned a server error (${status}). Try again shortly.`,
    }
  }
  if (status >= 400) {
    return {
      kind: 'blocked',
      message: `${host} refused the request (${status}). Use a public product page if you have one.`,
    }
  }
  return {
    kind: 'unknown',
    message: `Could not read ${host} (${status}).`,
  }
}

export function messageForFetchFailure(error: unknown, url: string): { kind: CrawlFailureKind; message: string } {
  const host = safeHost(url)
  if (error instanceof AppError) {
    return { kind: kindFromAppError(error), message: error.message }
  }
  if (isAbortError(error)) {
    return {
      kind: 'timeout',
      message: `${host} took too long to respond. The site may be down or very slow — try again, or use a lighter page.`,
    }
  }
  const text = error instanceof Error ? error.message.toLowerCase() : ''
  if (
    text.includes('enotfound') ||
    text.includes('getaddrinfo') ||
    text.includes('dns') ||
    text.includes('nxdomain')
  ) {
    return {
      kind: 'unreachable',
      message: `Could not find ${host}. Double-check the spelling — that domain may not exist.`,
    }
  }
  if (
    text.includes('econnrefused') ||
    text.includes('econnreset') ||
    text.includes('network') ||
    text.includes('fetch failed') ||
    text.includes('failed to fetch')
  ) {
    return {
      kind: 'unreachable',
      message: `Could not reach ${host}. The site may be offline, blocking us, or the URL is wrong.`,
    }
  }
  if (text.includes('certificate') || text.includes('ssl') || text.includes('tls')) {
    return {
      kind: 'blocked',
      message: `${host} has an SSL/TLS problem, so we cannot open it safely. Fix the certificate or try https on a working host.`,
    }
  }
  return {
    kind: 'unreachable',
    message: `Could not open ${host}. Check the URL and try again.`,
  }
}

export function crawlFailureError(
  kind: CrawlFailureKind,
  message: string,
  details?: Record<string, unknown>,
): AppError {
  const code =
    kind === 'not_found'
      ? 'not_found'
      : kind === 'rate_limited'
        ? 'rate_limited'
        : kind === 'not_html'
          ? 'validation'
          : 'upstream'
  return new AppError(code, message, { details: { kind, ...details } })
}

function kindFromAppError(error: AppError): CrawlFailureKind {
  const kind = error.details?.kind
  if (typeof kind === 'string' && FAILURE_KINDS.has(kind as CrawlFailureKind)) {
    return kind as CrawlFailureKind
  }
  if (error.code === 'not_found') return 'not_found'
  if (error.code === 'rate_limited') return 'rate_limited'
  if (error.code === 'validation') return 'not_html'
  return 'unknown'
}

function isAbortError(error: unknown): boolean {
  if (typeof error !== 'object' || error === null) return false
  if ('name' in error && error.name === 'AbortError') return true
  if (error instanceof Error && /aborted|abort/i.test(error.message)) return true
  return false
}

function safeHost(url: string): string {
  try {
    return new URL(url).hostname
  } catch {
    return 'that site'
  }
}

import { AppError } from '@/lib/errors'
import { getEnv } from '@/lib/env'
import { logger } from '@/lib/logger'
import { crawlFailureError, messageForFetchFailure, messageForHttpStatus } from '@/lib/crawl/errors'

export async function fetchPageHtml(url: string): Promise<{ html: string; finalUrl: string }> {
  const env = getEnv()
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), env.CRAWL_TIMEOUT_MS)
  try {
    const response = await fetch(url, {
      signal: controller.signal,
      redirect: 'follow',
      headers: {
        accept: 'text/html,application/xhtml+xml',
        'user-agent': 'SignalRoomBot/0.1 (+https://signalroom.app/bot)',
      },
    })
    if (!response.ok) {
      const mapped = messageForHttpStatus(response.status, url)
      throw crawlFailureError(mapped.kind, mapped.message, { status: response.status, url })
    }
    const contentType = response.headers.get('content-type') ?? ''
    if (!contentType.includes('html') && !contentType.includes('text/plain')) {
      throw crawlFailureError(
        'not_html',
        'That URL did not return a web page (HTML). Paste the product homepage, not a PDF or API link.',
        { contentType, url },
      )
    }
    return { html: await response.text(), finalUrl: response.url || url }
  } catch (error) {
    if (error instanceof AppError) throw error
    const mapped = messageForFetchFailure(error, url)
    logger.warn('crawl.fetch', 'page fetch failed', {
      url,
      kind: mapped.kind,
      error: error instanceof Error ? error.message : 'unknown',
    })
    throw crawlFailureError(mapped.kind, mapped.message, { url })
  } finally {
    clearTimeout(timer)
  }
}

import { AppError } from '@/lib/errors'
import { getEnv } from '@/lib/env'
import { logger } from '@/lib/logger'
import { crawlFailureError, messageForFetchFailure, messageForHttpStatus } from '@/lib/crawl/errors'

/** Fetch robots.txt / sitemap XML (not HTML pages). */
export async function fetchCrawlText(url: string): Promise<{ text: string; finalUrl: string }> {
  const env = getEnv()
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), env.CRAWL_TIMEOUT_MS)
  try {
    const response = await fetch(url, {
      signal: controller.signal,
      redirect: 'follow',
      headers: {
        accept: 'application/xml,text/xml,text/plain,*/*',
        'user-agent': 'SignalRoomBot/0.1 (+https://signalroom.app/bot)',
      },
    })
    if (!response.ok) {
      const mapped = messageForHttpStatus(response.status, url)
      throw crawlFailureError(mapped.kind, mapped.message, { status: response.status, url })
    }
    const text = await response.text()
    return { text, finalUrl: response.url || url }
  } catch (error) {
    if (error instanceof AppError) throw error
    const mapped = messageForFetchFailure(error, url)
    logger.warn('crawl.fetch', 'text fetch failed', {
      url,
      kind: mapped.kind,
      error: error instanceof Error ? error.message : 'unknown',
    })
    throw crawlFailureError(mapped.kind, mapped.message, { url })
  } finally {
    clearTimeout(timer)
  }
}

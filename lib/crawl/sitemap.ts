import { fetchCrawlText } from '@/lib/crawl/fetch-text'
import { isAllowedSiteHost } from '@/lib/crawl/hosts'
import { isSafePublicHttpUrl } from '@/lib/crawl/safe-url'
import { logger } from '@/lib/logger'

export type FetchText = (url: string) => Promise<{ text: string; finalUrl: string }>

export type ParsedSitemap =
  | { kind: 'urlset'; urls: string[] }
  | { kind: 'index'; sitemaps: string[] }
  | { kind: 'empty'; urls: string[]; sitemaps: string[] }

const LOC_RE = /<loc>\s*([^<]+?)\s*<\/loc>/gi
const MAX_SITEMAP_FETCHES = 5
const MAX_URLS_SCANNED = 800
const MAX_RESEARCH_URLS = 80

export function parseRobotsSitemapUrls(robotsText: string): string[] {
  const found: string[] = []
  for (const line of robotsText.split(/\r?\n/)) {
    const match = line.match(/^\s*sitemap\s*:\s*(\S+)/i)
    if (!match?.[1]) continue
    const url = match[1].trim()
    if (!found.includes(url)) found.push(url)
  }
  return found
}

export function parseSitemapXml(xml: string): ParsedSitemap {
  const isIndex = /<sitemapindex[\s>]/i.test(xml)
  const locs = [...xml.matchAll(LOC_RE)].map((match) => decodeXml(match[1]?.trim() ?? '')).filter(Boolean)
  if (isIndex) {
    return { kind: 'index', sitemaps: unique(locs) }
  }
  if (/<urlset[\s>]/i.test(xml) || locs.length > 0) {
    return { kind: 'urlset', urls: unique(locs) }
  }
  return { kind: 'empty', urls: [], sitemaps: [] }
}

export function scorePathForResearch(pathname: string): number {
  const path = pathname.toLowerCase() || '/'
  let score = 0
  if (path === '/' || path === '') score += 8
  if (/pric|plan|billing|cost|trial|demo/.test(path)) score += 10
  if (/about|company|team|story/.test(path)) score += 7
  if (/product|feature|solution|platform|how|offer|service/.test(path)) score += 6
  if (/customer|case|testimonial|proof|client/.test(path)) score += 6
  if (/faq|contact|security|integrat|partner/.test(path)) score += 4
  if (/\/(blog|news|press|wp-content|tag|category|author|cdn-cgi)(\/|$)/i.test(path)) score -= 12
  if ((path.match(/\//g) ?? []).length > 4) score -= 2
  return score
}

/** Keep confirmed high-value sitemap URLs; drop blog noise and low-signal paths. */
export function selectResearchUrls(urls: string[], limit = MAX_RESEARCH_URLS): string[] {
  const scored = urls
    .map((url) => {
      try {
        return { url, score: scorePathForResearch(new URL(url).pathname) }
      } catch {
        return { url, score: 0 }
      }
    })
    .filter((row) => row.score > 0)
    .sort((a, b) => b.score - a.score)
  return unique(scored.map((row) => row.url)).slice(0, limit)
}

export async function discoverSitemapUrls(options: {
  origins: string[]
  allowedHosts: Set<string>
  fetchText?: FetchText
  maxSitemapFetches?: number
  maxUrlsScanned?: number
}): Promise<{ urls: string[]; sitemapFiles: number }> {
  const fetchText = options.fetchText ?? fetchCrawlText
  const maxFetches = options.maxSitemapFetches ?? MAX_SITEMAP_FETCHES
  const maxScanned = options.maxUrlsScanned ?? MAX_URLS_SCANNED
  const scanned: string[] = []
  const sitemapQueue: string[] = []
  const seenSitemaps = new Set<string>()
  let fetches = 0

  for (const origin of unique(options.origins)) {
    const robotsUrl = `${origin.replace(/\/$/, '')}/robots.txt`
    try {
      const { text } = await fetchText(robotsUrl)
      for (const sitemap of parseRobotsSitemapUrls(text)) {
        enqueueSitemap(sitemap, sitemapQueue, seenSitemaps, options.allowedHosts)
      }
    } catch {
      // robots.txt is optional
    }
    enqueueSitemap(`${origin.replace(/\/$/, '')}/sitemap.xml`, sitemapQueue, seenSitemaps, options.allowedHosts)
  }

  while (sitemapQueue.length > 0 && fetches < maxFetches && scanned.length < maxScanned) {
    const sitemapUrl = sitemapQueue.shift()
    if (!sitemapUrl) break
    fetches += 1
    try {
      const { text, finalUrl } = await fetchText(sitemapUrl)
      if (!isAllowedHostUrl(finalUrl, options.allowedHosts)) continue
      const parsed = parseSitemapXml(text)
      if (parsed.kind === 'index') {
        for (const child of parsed.sitemaps) {
          enqueueSitemap(child, sitemapQueue, seenSitemaps, options.allowedHosts)
        }
        continue
      }
      for (const loc of parsed.urls) {
        if (!isAllowedHostUrl(loc, options.allowedHosts)) continue
        if (!scanned.includes(loc)) scanned.push(loc)
        if (scanned.length >= maxScanned) break
      }
    } catch (error) {
      logger.info('crawl.sitemap', 'sitemap fetch skipped', {
        url: sitemapUrl,
        error: error instanceof Error ? error.message : 'unknown',
      })
    }
  }

  return {
    urls: selectResearchUrls(scanned),
    sitemapFiles: fetches,
  }
}

function enqueueSitemap(
  url: string,
  queue: string[],
  seen: Set<string>,
  allowedHosts: Set<string>,
): void {
  if (!isAllowedHostUrl(url, allowedHosts)) return
  const normalized = url.trim()
  if (!normalized || seen.has(normalized)) return
  seen.add(normalized)
  queue.push(normalized)
}

function isAllowedHostUrl(url: string, allowedHosts: Set<string>): boolean {
  try {
    const parsed = new URL(url)
    if (!isSafePublicHttpUrl(parsed.toString())) return false
    return isAllowedSiteHost(parsed.hostname, allowedHosts)
  } catch {
    return false
  }
}

function decodeXml(value: string): string {
  return value
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
}

function unique(values: string[]): string[] {
  return values.filter((value, index, all) => value.length > 0 && all.indexOf(value) === index)
}

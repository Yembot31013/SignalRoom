import { AppError } from '@/lib/errors'
import { fetchPageHtml } from '@/lib/crawl/fetch-page'
import { isLikelyJsShell } from '@/lib/crawl/detect'
import {
  hostsForSite,
  isAllowedSiteHost,
  PRIORITY_PATHS,
  rootHomepageUrl,
} from '@/lib/crawl/hosts'
import { parseHtmlPage, type ParsedPage } from '@/lib/crawl/parse-html'

export type FetchHtml = (url: string) => Promise<{ html: string; finalUrl: string }>

export type ResearchPageCard = {
  url: string
  title: string
  description: string
  headings: string[]
  copy: string
  prices: string[]
  emails: string[]
  calendarLinks: string[]
  socialLinks: string[]
  siteLinks: string[]
  sameOriginLinks: string[]
  jsShell: boolean
}

export type CatalogEntry = {
  url: string
  opened: boolean
  title: string
}

function isPrivateIPv4(hostname: string): boolean {
  const parts = hostname.split('.').map((part) => Number(part))
  if (parts.length !== 4 || parts.some((part) => Number.isNaN(part))) return false
  const a = parts[0]
  const b = parts[1]
  if (a === undefined || b === undefined) return false
  if (a === 10 || a === 127) return true
  if (a === 169 && b === 254) return true
  if (a === 172 && b >= 16 && b <= 31) return true
  if (a === 192 && b === 168) return true
  return false
}

export function isSafePublicHttpUrl(url: string): boolean {
  try {
    const parsed = new URL(url)
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return false
    const host = parsed.hostname.toLowerCase()
    if (host === 'localhost' || host.endsWith('.localhost') || host.endsWith('.local')) return false
    if (host === '0.0.0.0' || host === '::1') return false
    if (isPrivateIPv4(host)) return false
    return true
  } catch {
    return false
  }
}

export function pathnameLabel(url: string): string {
  try {
    const path = new URL(url).pathname
    return path === '/' ? '/' : path
  } catch {
    return url
  }
}

export function pageToResearchCard(page: ParsedPage, jsShell = false): ResearchPageCard {
  const priceBlock = page.prices.length > 0 ? `\nPrices seen: ${page.prices.join(' · ')}` : ''
  return {
    url: page.url,
    title: page.title,
    description: page.description,
    headings: page.headings,
    copy: `${page.paragraphs.join('\n')}${priceBlock}`.slice(0, 4_000),
    prices: page.prices,
    emails: page.emails,
    calendarLinks: page.calendarLinks,
    socialLinks: page.socialLinks,
    siteLinks: page.siteLinks.slice(0, 32),
    sameOriginLinks: page.siteLinks.slice(0, 32),
    jsShell,
  }
}

export class SiteResearchSession {
  readonly origin: string
  readonly startUrl: string
  readonly rootUrl: string
  readonly maxPages: number
  private readonly allowedHosts: Set<string>
  private readonly fetchHtml: FetchHtml
  private readonly visited = new Set<string>()
  private readonly discovered = new Map<string, string>()
  private readonly opened = new Map<string, { page: ParsedPage; jsShell: boolean }>()

  constructor(options: { startUrl: string; maxPages: number; fetchHtml?: FetchHtml }) {
    this.startUrl = options.startUrl
    this.origin = new URL(options.startUrl).origin
    this.rootUrl = rootHomepageUrl(options.startUrl)
    this.maxPages = options.maxPages
    this.allowedHosts = hostsForSite(options.startUrl)
    this.fetchHtml = options.fetchHtml ?? fetchPageHtml
    this.discover(options.startUrl, 'Start URL')
    this.seedPriorityCatalog()
  }

  pages(): ParsedPage[] {
    return [...this.opened.values()].map((entry) => entry.page)
  }

  catalog(): CatalogEntry[] {
    return [...this.discovered.entries()].map(([url, title]) => ({
      url,
      title,
      opened: this.opened.has(url),
    }))
  }

  unread(): CatalogEntry[] {
    return this.catalog().filter((entry) => !entry.opened)
  }

  /** High-value unread URLs (pricing, about, root company site, etc.). */
  priorityUnread(): CatalogEntry[] {
    const scored = this.unread().map((entry) => {
      const path = pathnameLabel(entry.url).toLowerCase()
      let score = 0
      if (entry.url === this.rootUrl || path === '/') score += 8
      if (/pric|plan|billing|cost/.test(path)) score += 10
      if (/about|company|team|story/.test(path)) score += 7
      if (/product|feature|solution|platform|how/.test(path)) score += 6
      if (/customer|case|testimonial|proof/.test(path)) score += 6
      if (/faq|contact|security|integrat/.test(path)) score += 4
      return { entry, score }
    })
    return scored
      .filter((row) => row.score > 0)
      .sort((a, b) => b.score - a.score)
      .map((row) => row.entry)
  }

  async open(rawUrl: string): Promise<
    | { ok: true; card: ResearchPageCard; alreadyOpened: boolean }
    | { ok: false; message: string }
  > {
    const resolved = this.resolveAllowed(rawUrl)
    if (!resolved) {
      return {
        ok: false,
        message: 'Only pages on this company site (including the root domain) can be opened.',
      }
    }
    const existing = this.opened.get(resolved)
    if (existing) {
      return { ok: true, alreadyOpened: true, card: pageToResearchCard(existing.page, existing.jsShell) }
    }
    if (this.opened.size >= this.maxPages) {
      return { ok: false, message: `Page budget reached (${this.maxPages}). Search opened pages instead.` }
    }
    this.visited.add(resolved)
    try {
      const { html, finalUrl } = await this.fetchHtml(resolved)
      const settled = this.resolveAllowed(finalUrl)
      if (!settled || !isSafePublicHttpUrl(finalUrl)) {
        return {
          ok: false,
          message: 'Redirect left this company site or hit a blocked host — skipped.',
        }
      }
      const page = parseHtmlPage(settled, html)
      const jsShell = isLikelyJsShell(html)
      this.opened.set(settled, { page, jsShell })
      this.discover(settled, page.title || pathnameLabel(settled))
      for (const link of page.siteLinks) {
        this.discover(link, pathnameLabel(link))
      }
      return { ok: true, alreadyOpened: false, card: pageToResearchCard(page, jsShell) }
    } catch (error) {
      const message = error instanceof AppError ? error.message : 'Could not fetch page.'
      return { ok: false, message }
    }
  }

  search(query: string): Array<{ url: string; title: string; excerpt: string }> {
    const needle = query.trim().toLowerCase()
    if (!needle) return []
    const hits: Array<{ url: string; title: string; excerpt: string; score: number }> = []
    for (const { page } of this.opened.values()) {
      const haystacks = [
        page.title,
        page.description,
        ...page.headings,
        ...page.paragraphs,
        ...page.prices,
        ...page.emails,
      ]
      const match = haystacks.find((text) => text.toLowerCase().includes(needle))
      if (!match) continue
      hits.push({
        url: page.url,
        title: page.title || pathnameLabel(page.url),
        excerpt: match.slice(0, 320),
        score: page.title.toLowerCase().includes(needle)
          ? 3
          : page.prices.some((price) => price.toLowerCase().includes(needle))
            ? 2
            : 1,
      })
    }
    return hits
      .sort((a, b) => b.score - a.score)
      .slice(0, 16)
      .map(({ url, title, excerpt }) => ({ url, title, excerpt }))
  }

  private seedPriorityCatalog(): void {
    const bases = [this.origin, new URL(this.rootUrl).origin]
    for (const base of bases) {
      this.discover(`${base}/`, base === this.origin ? 'Start site home' : 'Company root home')
      for (const path of PRIORITY_PATHS) {
        this.discover(`${base}${path}`, pathnameLabel(path))
      }
    }
  }

  private discover(url: string, title: string): void {
    const resolved = this.resolveAllowed(url)
    if (!resolved) return
    if (!this.discovered.has(resolved)) this.discovered.set(resolved, title)
  }

  private resolveAllowed(rawUrl: string): string | null {
    try {
      const parsed = new URL(rawUrl, this.startUrl)
      if (!isAllowedSiteHost(parsed.hostname, this.allowedHosts)) return null
      if (!isSafePublicHttpUrl(parsed.toString())) return null
      parsed.hash = ''
      return parsed.toString()
    } catch {
      return null
    }
  }
}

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
import { isSafePublicHttpUrl } from '@/lib/crawl/safe-url'
import {
  discoverSitemapUrls,
  scorePathForResearch,
  type FetchText,
} from '@/lib/crawl/sitemap'

/** Seeded guesses worth one attempt when sitemap/nav did not confirm the page. */
const MUST_TRY_SEED =
  /^\/(pricing|plans|price|about|about-us|company|product|products|features|solutions|customers|case-studies|faq|faqs)(\/|$)/i

export type FetchHtml = (url: string) => Promise<{ html: string; finalUrl: string }>
export { isSafePublicHttpUrl }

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
  const offerBlock = page.offers.length > 0 ? `\nOffers seen: ${page.offers.join(' · ')}` : ''
  return {
    url: page.url,
    title: page.title,
    description: page.description,
    headings: page.headings,
    copy: `${page.paragraphs.join('\n')}${priceBlock}${offerBlock}`.slice(0, 6_000),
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
  private readonly failed = new Set<string>()
  /** URLs found via real <a href> navigation — preferred over guessed seed paths. */
  private readonly fromNav = new Set<string>()
  /** URLs confirmed in robots/sitemap — preferred over guessed seed paths. */
  private readonly fromSitemap = new Set<string>()
  private readonly fromSeed = new Set<string>()
  private readonly discovered = new Map<string, string>()
  private readonly opened = new Map<string, { page: ParsedPage; jsShell: boolean }>()
  private readonly fetchText: FetchText | undefined

  constructor(options: {
    startUrl: string
    maxPages: number
    fetchHtml?: FetchHtml
    fetchText?: FetchText
  }) {
    this.startUrl = options.startUrl
    this.origin = new URL(options.startUrl).origin
    this.rootUrl = rootHomepageUrl(options.startUrl)
    this.maxPages = options.maxPages
    this.allowedHosts = hostsForSite(options.startUrl)
    this.fetchHtml = options.fetchHtml ?? fetchPageHtml
    this.fetchText = options.fetchText
    this.discover(options.startUrl, 'Start URL')
    this.fromNav.add(this.resolveAllowed(options.startUrl) ?? options.startUrl)
    this.seedPriorityCatalog()
  }

  /**
   * Load robots.txt + sitemap.xml to discover real URLs before guessing paths.
   * When sitemap yields pages, guessed seeds that were never confirmed are dropped.
   */
  async ingestSitemaps(): Promise<{ urls: number; sitemapFiles: number }> {
    const origins = [this.origin, new URL(this.rootUrl).origin].filter(
      (origin, index, all) => all.indexOf(origin) === index,
    )
    const result = await discoverSitemapUrls({
      origins,
      allowedHosts: this.allowedHosts,
      fetchText: this.fetchText,
    })
    for (const url of result.urls) {
      const resolved = this.resolveAllowed(url)
      if (!resolved) continue
      this.fromSitemap.add(resolved)
      this.discover(resolved, `Sitemap ${pathnameLabel(resolved)}`)
    }
    if (result.urls.length > 0) {
      this.pruneGuessedSeeds()
    }
    return { urls: result.urls.length, sitemapFiles: result.sitemapFiles }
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
    return this.catalog().filter((entry) => !entry.opened && !this.failed.has(entry.url))
  }

  /** High-value unread URLs (pricing, about, root company site, etc.). */
  priorityUnread(): CatalogEntry[] {
    const scored = this.unread().map((entry) => {
      const path = pathnameLabel(entry.url).toLowerCase()
      let score = scorePathForResearch(path)
      // Confirmed URLs beat guessed /features-style seeds that often 404.
      if (this.fromSitemap.has(entry.url)) score += 6
      if (this.fromNav.has(entry.url)) score += 5
      if (this.fromSeed.has(entry.url) && !this.fromSitemap.has(entry.url) && !this.fromNav.has(entry.url)) {
        score -= MUST_TRY_SEED.test(path) ? 1 : 4
      }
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
    if (this.failed.has(resolved)) {
      return { ok: false, message: 'Already skipped this URL earlier in the hunt.' }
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
        this.failed.add(resolved)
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
        const linkUrl = this.resolveAllowed(link)
        if (!linkUrl) continue
        this.fromNav.add(linkUrl)
        const label = page.linkLabels[linkUrl] || pathnameLabel(linkUrl)
        this.discover(linkUrl, label)
      }
      return { ok: true, alreadyOpened: false, card: pageToResearchCard(page, jsShell) }
    } catch (error) {
      this.failed.add(resolved)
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
      const home = `${base}/`
      this.discover(home, base === this.origin ? 'Start site home' : 'Company root home')
      for (const path of PRIORITY_PATHS) {
        const url = `${base}${path}`
        const resolved = this.resolveAllowed(url)
        if (!resolved) continue
        this.fromSeed.add(resolved)
        this.discover(resolved, pathnameLabel(path))
      }
    }
  }

  /** After sitemap confirms real URLs, stop probing guessed paths that were never linked. */
  private pruneGuessedSeeds(): void {
    for (const url of [...this.fromSeed]) {
      if (this.fromNav.has(url) || this.fromSitemap.has(url)) continue
      if (this.opened.has(url)) continue
      this.discovered.delete(url)
      this.fromSeed.delete(url)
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

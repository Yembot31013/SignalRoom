import { load } from 'cheerio'
import { hostsForSite, isAllowedSiteHost } from '@/lib/crawl/hosts'

export type ParsedPage = {
  url: string
  title: string
  description: string
  headings: string[]
  paragraphs: string[]
  prices: string[]
  offers: string[]
  jsonLdNames: string[]
  siteLinks: string[]
  /** Absolute URL → anchor label (for catalog titles). */
  linkLabels: Record<string, string>
  sameOriginLinks: string[]
  calendarLinks: string[]
  emails: string[]
  socialLinks: string[]
}

const PRICE_RE =
  /(?:USD|EUR|GBP|NGN|\$|€|£|₦)\s?\d[\d,]*(?:\.\d+)?(?:\s*(?:\/|per)\s*\w+)?|\d[\d,]*(?:\.\d+)?\s*(?:USD|EUR|GBP|NGN)\b|from\s+\$?\d[\d,]*/gi

const OFFER_RE =
  /\b(?:\d+\s*[-–]?\s*day(?:s)?\s+free\s+trial|free\s+trial(?:\s+for\s+\d+\s+days?)?|free\s+for\s+\d+\s+(?:days?|weeks?|months?)|start\s+free|no\s+credit\s+card|freemium|money[- ]back\s+guarantee)\b/gi

export function parseHtmlPage(url: string, html: string): ParsedPage {
  const $ = load(html)
  const allowed = hostsForSite(url)
  const title =
    $('meta[property="og:title"]').attr('content')?.trim() ||
    $('title').first().text().trim() ||
    ''
  const description =
    $('meta[property="og:description"]').attr('content')?.trim() ||
    $('meta[name="description"]').attr('content')?.trim() ||
    ''
  const headings = $('h1, h2, h3')
    .toArray()
    .map((el) => $(el).text().replace(/\s+/g, ' ').trim())
    .filter((text) => text.length > 0)
    .slice(0, 24)
  const rawBlocks = $('p, li, td, th, [class*="price"], [class*="pricing"], [data-price]')
    .toArray()
    .map((el) => $(el).text().replace(/\s+/g, ' ').trim())
    .filter((text) => text.length > 0)
  const longBlocks = rawBlocks.filter((text) => text.length > 40)
  const priceSnippets = rawBlocks.filter(
    (text) => text.length <= 40 && collectPrices([text]).length > 0,
  )
  const paragraphs = [...longBlocks, ...priceSnippets].slice(0, 32)
  const prices = collectPrices([...rawBlocks, description, ...headings]).slice(0, 24)
  const offers = collectOffers([...rawBlocks, description, ...headings]).slice(0, 12)
  const jsonLdNames: string[] = []
  $('script[type="application/ld+json"]').each((_, el) => {
    try {
      collectJsonLdNames(JSON.parse($(el).text()) as unknown, jsonLdNames)
    } catch {
      return
    }
  })
  const linkLabels: Record<string, string> = {}
  const siteLinks = $('a[href]')
    .toArray()
    .map((el) => {
      const href = $(el).attr('href')
      if (!href) return null
      try {
        const absolute = new URL(href, url).toString()
        const parsed = new URL(absolute)
        if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null
        if (!isAllowedSiteHost(parsed.hostname, allowed)) return null
        const label = $(el).text().replace(/\s+/g, ' ').trim()
        if (label && label.length < 80 && !linkLabels[absolute]) {
          linkLabels[absolute] = label
        }
        return absolute
      } catch {
        return null
      }
    })
    .filter((href): href is string => href !== null)
    .filter((href, index, all) => all.indexOf(href) === index)
    .slice(0, 48)

  const calendarLinks = siteLinks
    .concat(
      $('a[href]')
        .toArray()
        .map((el) => $(el).attr('href'))
        .filter((href): href is string => typeof href === 'string'),
    )
    .filter((href) => /cal\.com|calendly\.com|tidycal\.com/i.test(href))
    .filter((href, index, all) => all.indexOf(href) === index)
    .slice(0, 6)

  const emails = $('a[href^="mailto:"]')
    .toArray()
    .map((el) => {
      const href = $(el).attr('href')
      if (!href) return ''
      return href.replace(/^mailto:/i, '').split('?')[0] ?? ''
    })
    .filter((email) => email.includes('@'))
    .filter((email, index, all) => all.indexOf(email) === index)
    .slice(0, 8)

  const socialLinks = $('a[href]')
    .toArray()
    .map((el) => $(el).attr('href'))
    .filter((href): href is string => typeof href === 'string' && href.length > 0)
    .map((href) => {
      try {
        return new URL(href, url).toString()
      } catch {
        return null
      }
    })
    .filter(
      (href): href is string =>
        href !== null &&
        /linkedin\.com|twitter\.com|x\.com|facebook\.com|instagram\.com|youtube\.com/i.test(href),
    )
    .filter((href, index, all) => all.indexOf(href) === index)
    .slice(0, 12)

  return {
    url,
    title,
    description,
    headings,
    paragraphs,
    prices,
    offers,
    jsonLdNames: jsonLdNames.slice(0, 12),
    siteLinks,
    linkLabels,
    sameOriginLinks: siteLinks,
    calendarLinks,
    emails,
    socialLinks,
  }
}

function collectPrices(texts: string[]): string[] {
  const found: string[] = []
  for (const text of texts) {
    const matches = text.match(PRICE_RE)
    if (!matches) continue
    for (const match of matches) {
      const cleaned = match.replace(/\s+/g, ' ').trim()
      if (cleaned.length < 2) continue
      if (!found.includes(cleaned)) found.push(cleaned)
    }
  }
  return found
}

function collectOffers(texts: string[]): string[] {
  const found: string[] = []
  for (const text of texts) {
    const matches = text.match(OFFER_RE)
    if (!matches) continue
    for (const match of matches) {
      const cleaned = match.replace(/\s+/g, ' ').trim()
      if (cleaned.length < 4) continue
      if (!found.includes(cleaned)) found.push(cleaned)
    }
  }
  return found
}

function collectJsonLdNames(value: unknown, into: string[]): void {
  if (Array.isArray(value)) {
    for (const item of value) collectJsonLdNames(item, into)
    return
  }
  if (typeof value !== 'object' || value === null) return
  if ('name' in value && typeof value.name === 'string' && value.name.trim()) {
    into.push(value.name.trim())
  }
  if ('@graph' in value) collectJsonLdNames(value['@graph'], into)
}

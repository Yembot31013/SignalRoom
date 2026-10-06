import { emptyProjectDocs, filled } from '@/lib/docs/empty'
import type { ProjectDocs } from '@/lib/schemas'
import { nowIso } from '@/lib/schemas'
import type { ParsedPage } from '@/lib/crawl/parse-html'

function documentFromPage(page: ParsedPage, index: number) {
  const priceHint = page.prices[0] ? ` Pricing signals: ${page.prices.slice(0, 4).join(', ')}.` : ''
  return {
    id: `crawl-${index + 1}`,
    title: page.title || page.url,
    summary: (page.description || page.paragraphs[0] || 'Captured page snapshot.') + priceHint,
    tags: page.prices.length > 0 ? ['Crawl', 'Pricing'] : ['Crawl'],
    lastUpdated: new Date().toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    }),
    sourceUrl: page.url,
  }
}

export function docsFromParsedPages(websiteUrl: string, pages: ParsedPage[]): ProjectDocs {
  const home = pages[0]
  const name =
    home?.jsonLdNames[0] ||
    home?.title.replace(/\s*[|\-–].*$/, '').trim() ||
    new URL(websiteUrl).hostname.replace(/^www\./, '')
  const description = home?.description || home?.paragraphs[0] || ''
  const calendar = pages.flatMap((page) => page.calendarLinks)[0] ?? ''
  const email = pages.flatMap((page) => page.emails)[0] ?? ''
  const socials = pages
    .flatMap((page) => page.socialLinks)
    .filter((href, index, all) => all.indexOf(href) === index)
    .slice(0, 8)
  const allPrices = pages.flatMap((page) => page.prices)
  const pricingSummary = allPrices.filter((item, index, all) => all.indexOf(item) === index).slice(0, 8).join(' · ')
  const seed = emptyProjectDocs(websiteUrl)
  return {
    ...seed,
    company: {
      ...seed.company,
      name: filled(name, 'crawl'),
      website: filled(websiteUrl, 'crawl'),
      description: filled(description, 'crawl'),
      contactEmail: filled(email, email ? 'crawl' : 'ai'),
      socials,
    },
    positioning: {
      ...seed.positioning,
      oneLiner: filled(description, 'crawl'),
    },
    commercial: {
      ...seed.commercial,
      pricing: filled(pricingSummary, pricingSummary ? 'crawl' : 'ai'),
      calendarLink: filled(calendar, calendar ? 'crawl' : 'ai'),
    },
    documents: pages.slice(0, 40).map((page, index) => documentFromPage(page, index)),
    extractedAt: nowIso(),
    sourceUrl: websiteUrl,
  }
}

export function attachOpenedPages(docs: ProjectDocs, pages: ParsedPage[]): ProjectDocs {
  return {
    ...docs,
    documents: pages.slice(0, 40).map((page, index) => documentFromPage(page, index)),
  }
}

export function docsInsights(docs: ProjectDocs): Array<{ label: string; value: string }> {
  const rows: Array<{ label: string; value: string }> = []
  const push = (label: string, value: string) => {
    if (value.trim()) rows.push({ label, value: value.trim() })
  }
  push('Brand', docs.company.name.value)
  push('Industry', docs.company.industry.value)
  push('HQ', docs.company.location.value)
  push('Category', docs.positioning.category.value)
  push('Offer', docs.positioning.oneLiner.value)
  push('Pricing', docs.commercial.pricing.value)
  push('Proof', docs.product.proof.value)
  return rows
}

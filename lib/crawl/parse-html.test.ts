import { describe, expect, it } from 'vitest'
import { parseHtmlPage } from '@/lib/crawl/parse-html'
import { docsFromParsedPages } from '@/lib/onboarding/extract'

describe('parseHtmlPage', () => {
  it('reads title, description and same-origin links', () => {
    const page = parseHtmlPage(
      'https://acme.test/about',
      `<html><head>
        <title>Acme Fleet | Home</title>
        <meta name="description" content="Dispatch software for courier fleets." />
      </head><body>
        <h1>Acme Fleet</h1>
        <p>We help courier companies assign riders and confirm drop-offs across every branch in Lagos.</p>
        <a href="/pricing">Pricing</a>
        <a href="https://other.test">Elsewhere</a>
      </body></html>`,
    )
    expect(page.title).toBe('Acme Fleet | Home')
    expect(page.description).toContain('Dispatch software')
    expect(page.sameOriginLinks.some((link) => link.includes('/pricing'))).toBe(true)
  })

  it('extracts mailto and social links', () => {
    const page = parseHtmlPage(
      'https://acme.test',
      `<html><body>
        <a href="mailto:hello@acme.test">Email</a>
        <a href="https://linkedin.com/company/acme">LinkedIn</a>
      </body></html>`,
    )
    expect(page.emails).toEqual(['hello@acme.test'])
    expect(page.socialLinks.some((link) => link.includes('linkedin.com'))).toBe(true)
  })
})

describe('docsFromParsedPages', () => {
  it('fills company name from the page title', () => {
    const docs = docsFromParsedPages('https://acme.test', [
      {
        url: 'https://acme.test',
        title: 'Acme Fleet | Home',
        description: 'Dispatch software',
        headings: ['Acme Fleet'],
        paragraphs: ['We help courier companies assign riders.'],
        prices: ['$49 / branch'],
        offers: ['14-day free trial'],
        jsonLdNames: [],
        siteLinks: [],
        linkLabels: {},
        sameOriginLinks: [],
        calendarLinks: [],
        emails: [],
        socialLinks: [],
      },
    ])
    expect(docs.company.name.value).toBe('Acme Fleet')
    expect(docs.company.name.source).toBe('crawl')
    expect(docs.positioning.oneLiner.value).toBe('Dispatch software')
    expect(docs.commercial.pricing.value).toContain('$49')
    expect(docs.commercial.pricing.value).toContain('free trial')
    expect(docs.documents[0]?.sourceUrl).toBe('https://acme.test')
    expect(docs.sourceUrl).toBe('https://acme.test')
  })

  it('distinguishes crawled pages that share the same meta description', () => {
    const shared = 'Advanced B2B logistics platform.'
    const docs = docsFromParsedPages('https://acme.test', [
      {
        url: 'https://acme.test/',
        title: 'Acme Business',
        description: shared,
        headings: ['Acme Business'],
        paragraphs: ['Homepage copy about courier dispatch for branch managers.'],
        prices: [],
        offers: [],
        jsonLdNames: [],
        siteLinks: [],
        linkLabels: {},
        sameOriginLinks: [],
        calendarLinks: [],
        emails: [],
        socialLinks: [],
      },
      {
        url: 'https://acme.test/pricing',
        title: 'Acme Business',
        description: shared,
        headings: ['Pricing'],
        paragraphs: ['Scale plan is $99 per branch each month with route optimization.'],
        prices: ['$99'],
        offers: [],
        jsonLdNames: [],
        siteLinks: [],
        linkLabels: {},
        sameOriginLinks: [],
        calendarLinks: [],
        emails: [],
        socialLinks: [],
      },
    ])
    expect(docs.documents[0]?.title).toBe('Acme Business')
    expect(docs.documents[1]?.title).toMatch(/Pricing/i)
    expect(docs.documents[1]?.summary).toContain('Scale plan')
  })
})

describe('parseHtmlPage offers', () => {
  it('captures free trial language and short price snippets', () => {
    const page = parseHtmlPage(
      'https://acme.test/pricing',
      `<html><body>
        <h1>Pricing</h1>
        <li>$49/mo</li>
        <p>Start with a 14-day free trial. No credit card required for onboarding.</p>
      </body></html>`,
    )
    expect(page.prices.some((price) => price.includes('49'))).toBe(true)
    expect(page.offers.some((offer) => /free trial/i.test(offer))).toBe(true)
  })
})

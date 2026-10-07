import { describe, expect, it } from 'vitest'
import { AppError } from '@/lib/errors'
import { isSafePublicHttpUrl, SiteResearchSession } from '@/lib/onboarding/site-session'

describe('SiteResearchSession', () => {
  it('opens deep pages, prices, and company root without leaving the site family', async () => {
    const session = new SiteResearchSession({
      startUrl: 'https://app.acme.test',
      maxPages: 8,
      fetchHtml: async (url) => {
        if (url === 'https://app.acme.test/' || url === 'https://app.acme.test') {
          return {
            finalUrl: 'https://app.acme.test/',
            html: `<html><head><title>Acme App</title></head><body>
              <p>We help courier companies assign riders across Lagos.</p>
              <a href="/pricing">Pricing</a>
              <a href="https://acme.test/about">About company</a>
            </body></html>`,
          }
        }
        if (url.includes('app.acme.test') && url.includes('/pricing')) {
          return {
            finalUrl: 'https://app.acme.test/pricing',
            html: `<html><head><title>Pricing</title></head><body>
              <p class="price">Plans start at $49 per branch each month for dispatch software.</p>
            </body></html>`,
          }
        }
        if (url === 'https://acme.test/' || url === 'https://acme.test') {
          return {
            finalUrl: 'https://acme.test/',
            html: `<html><head><title>Acme</title></head><body>
              <p>Acme builds fleet software for growing courier networks worldwide.</p>
            </body></html>`,
          }
        }
        if (url.includes('acme.test/about')) {
          return {
            finalUrl: 'https://acme.test/about',
            html: `<html><head><title>About Acme</title></head><body>
              <p>Founded in Lagos to make courier dispatch reliable for every branch manager.</p>
            </body></html>`,
          }
        }
        throw new Error(`unexpected ${url}`)
      },
    })
    const home = await session.open('https://app.acme.test')
    expect(home.ok).toBe(true)
    const blocked = await session.open('https://evil.test/steal')
    expect(blocked.ok).toBe(false)
    const pricing = await session.open('https://app.acme.test/pricing')
    expect(pricing.ok).toBe(true)
    if (pricing.ok) {
      expect(pricing.card.prices.some((price) => price.includes('49'))).toBe(true)
    }
    const root = await session.open(session.rootUrl)
    expect(root.ok).toBe(true)
    const about = await session.open('https://acme.test/about')
    expect(about.ok).toBe(true)
    const hits = session.search('49')
    expect(hits.some((hit) => hit.url.includes('/pricing'))).toBe(true)
    expect(session.priorityUnread().length).toBeGreaterThan(0)
  })

  it('rejects private hosts', () => {
    expect(isSafePublicHttpUrl('http://127.0.0.1')).toBe(false)
    expect(isSafePublicHttpUrl('https://acme.test/about')).toBe(true)
  })

  it('rejects redirects that leave the company site', async () => {
    const session = new SiteResearchSession({
      startUrl: 'https://acme.test',
      maxPages: 4,
      fetchHtml: async () => ({
        finalUrl: 'https://evil.test/phish',
        html: '<html><body><p>Nope</p></body></html>',
      }),
    })
    const result = await session.open('https://acme.test/pricing')
    expect(result.ok).toBe(false)
  })

  it('loads sitemap URLs and drops guessed seeds that were never confirmed', async () => {
    const session = new SiteResearchSession({
      startUrl: 'https://acme.test',
      maxPages: 8,
      fetchHtml: async () => {
        throw new AppError('not_found', 'unused')
      },
      fetchText: async (url) => {
        if (url.endsWith('/robots.txt')) {
          return {
            finalUrl: url,
            text: 'User-agent: *\nSitemap: https://acme.test/sitemap.xml\n',
          }
        }
        if (url.includes('sitemap.xml')) {
          return {
            finalUrl: url,
            text: `<?xml version="1.0"?>
              <urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
                <url><loc>https://acme.test/pricing</loc></url>
                <url><loc>https://acme.test/about</loc></url>
                <url><loc>https://acme.test/blog/old-post</loc></url>
              </urlset>`,
          }
        }
        throw new AppError('not_found', 'missing')
      },
    })
    const before = session.unread().some((entry) => entry.url.includes('/features'))
    expect(before).toBe(true)
    const result = await session.ingestSitemaps()
    expect(result.urls).toBeGreaterThanOrEqual(2)
    expect(session.unread().some((entry) => entry.url.includes('/pricing'))).toBe(true)
    expect(session.unread().some((entry) => entry.url.includes('/about'))).toBe(true)
    expect(session.unread().some((entry) => entry.url.includes('/blog/'))).toBe(false)
    expect(session.unread().some((entry) => entry.url.includes('/features'))).toBe(false)
    const top = session.priorityUnread()[0]?.url ?? ''
    expect(top).toMatch(/pricing|about/)
  })

  it('does not re-offer failed guessed paths and prefers real nav links', async () => {
    const session = new SiteResearchSession({
      startUrl: 'https://acme.test',
      maxPages: 6,
      fetchHtml: async (url) => {
        if (url.includes('/features')) {
          throw new AppError('not_found', 'Nothing found at that URL (404).')
        }
        if (url === 'https://acme.test/' || url === 'https://acme.test') {
          return {
            finalUrl: 'https://acme.test/',
            html: `<html><head><title>Acme</title></head><body>
              <p>Courier ops software for branch managers across Nigeria.</p>
              <a href="/pricing">See pricing</a>
            </body></html>`,
          }
        }
        if (url.includes('/pricing')) {
          return {
            finalUrl: 'https://acme.test/pricing',
            html: `<html><head><title>Pricing</title></head><body>
              <p class="price">From $49 per branch each month.</p>
            </body></html>`,
          }
        }
        throw new AppError('not_found', 'Nothing found at that URL (404).')
      },
    })
    await session.open('https://acme.test')
    const features = await session.open('https://acme.test/features')
    expect(features.ok).toBe(false)
    const again = await session.open('https://acme.test/features')
    expect(again.ok).toBe(false)
    expect(again.ok === false && again.message).toMatch(/already skipped/i)
    expect(session.unread().some((entry) => entry.url.includes('/features'))).toBe(false)
    const priority = session.priorityUnread().map((entry) => entry.url)
    expect(priority.some((url) => url.includes('/pricing'))).toBe(true)
  })
})

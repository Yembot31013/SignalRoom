import { describe, expect, it } from 'vitest'
import {
  parseRobotsSitemapUrls,
  parseSitemapXml,
  scorePathForResearch,
  selectResearchUrls,
} from '@/lib/crawl/sitemap'

describe('parseRobotsSitemapUrls', () => {
  it('reads Sitemap directives case-insensitively', () => {
    const robots = `
User-agent: *
Disallow: /admin
Sitemap: https://acme.test/sitemap.xml
sitemap: https://acme.test/sitemap-pages.xml
`
    expect(parseRobotsSitemapUrls(robots)).toEqual([
      'https://acme.test/sitemap.xml',
      'https://acme.test/sitemap-pages.xml',
    ])
  })
})

describe('parseSitemapXml', () => {
  it('reads urlset locs', () => {
    const xml = `<?xml version="1.0"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <url><loc>https://acme.test/pricing</loc></url>
  <url><loc>https://acme.test/about</loc></url>
</urlset>`
    const parsed = parseSitemapXml(xml)
    expect(parsed.kind).toBe('urlset')
    if (parsed.kind !== 'urlset') throw new Error('expected urlset')
    expect(parsed.urls).toEqual(['https://acme.test/pricing', 'https://acme.test/about'])
  })

  it('reads sitemap index child locs', () => {
    const xml = `<?xml version="1.0"?>
<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <sitemap><loc>https://acme.test/sitemap-0.xml</loc></sitemap>
  <sitemap><loc>https://acme.test/sitemap-1.xml</loc></sitemap>
</sitemapindex>`
    const parsed = parseSitemapXml(xml)
    expect(parsed.kind).toBe('index')
    if (parsed.kind !== 'index') throw new Error('expected index')
    expect(parsed.sitemaps).toEqual([
      'https://acme.test/sitemap-0.xml',
      'https://acme.test/sitemap-1.xml',
    ])
  })
})

describe('selectResearchUrls', () => {
  it('keeps high-value paths and drops blog noise', () => {
    expect(scorePathForResearch('/pricing')).toBeGreaterThan(scorePathForResearch('/blog/hello'))
    const selected = selectResearchUrls([
      'https://acme.test/blog/post-1',
      'https://acme.test/pricing',
      'https://acme.test/about',
      'https://acme.test/blog/post-2',
      'https://acme.test/features',
    ])
    expect(selected).toContain('https://acme.test/pricing')
    expect(selected).toContain('https://acme.test/about')
    expect(selected).toContain('https://acme.test/features')
    expect(selected.some((url) => url.includes('/blog/'))).toBe(false)
  })
})

describe('discoverSitemapUrls', () => {
  it('follows robots Sitemap and filters to research URLs', async () => {
    const { discoverSitemapUrls } = await import('@/lib/crawl/sitemap')
    const result = await discoverSitemapUrls({
      origins: ['https://acme.test'],
      allowedHosts: new Set(['acme.test', 'www.acme.test']),
      fetchText: async (url) => {
        if (url.endsWith('/robots.txt')) {
          return { finalUrl: url, text: 'Sitemap: https://acme.test/sitemap.xml\n' }
        }
        return {
          finalUrl: url,
          text: `<?xml version="1.0"?><urlset>
            <url><loc>https://acme.test/pricing</loc></url>
            <url><loc>https://evil.test/steal</loc></url>
            <url><loc>https://acme.test/blog/x</loc></url>
          </urlset>`,
        }
      },
    })
    expect(result.urls).toContain('https://acme.test/pricing')
    expect(result.urls.some((url) => url.includes('evil.test'))).toBe(false)
    expect(result.urls.some((url) => url.includes('/blog/'))).toBe(false)
  })
})

import { describe, expect, it } from 'vitest'
import {
  hostsForSite,
  isAllowedSiteHost,
  registrableDomain,
  rootHomepageUrl,
} from '@/lib/crawl/hosts'

describe('crawl hosts', () => {
  it('maps product subdomains to the company root', () => {
    expect(registrableDomain('app.acme.test')).toBe('acme.test')
    expect(rootHomepageUrl('https://docs.acme.test/guide')).toBe('https://acme.test/')
    const hosts = hostsForSite('https://www.docs.acme.test/x')
    expect(hosts.has('acme.test')).toBe(true)
    expect(hosts.has('www.acme.test')).toBe(true)
  })

  it('allows apex and www interchangeably', () => {
    const hosts = hostsForSite('https://acme.test/pricing')
    expect(isAllowedSiteHost('www.acme.test', hosts)).toBe(true)
    expect(isAllowedSiteHost('evil.test', hosts)).toBe(false)
  })
})

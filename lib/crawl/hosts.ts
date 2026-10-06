/** Hostname helpers for site-family crawl (apex ↔ www ↔ product subdomain). */

export function bareHostname(hostname: string): string {
  return hostname.toLowerCase().replace(/^www\./, '')
}

/** Best-effort registrable domain without a public-suffix list. */
export function registrableDomain(hostname: string): string {
  const bare = bareHostname(hostname)
  const parts = bare.split('.').filter(Boolean)
  if (parts.length <= 2) return bare
  const multiPartTlds = new Set(['co.uk', 'com.au', 'co.za', 'com.br', 'co.in', 'com.ng'])
  const lastTwo = parts.slice(-2).join('.')
  if (multiPartTlds.has(lastTwo) && parts.length >= 3) {
    return parts.slice(-3).join('.')
  }
  return lastTwo
}

export function hostsForSite(startUrl: string): Set<string> {
  const host = new URL(startUrl).hostname.toLowerCase()
  const bare = bareHostname(host)
  const root = registrableDomain(host)
  return new Set([host, bare, `www.${bare}`, root, `www.${root}`])
}

export function isAllowedSiteHost(hostname: string, allowed: Set<string>): boolean {
  const host = hostname.toLowerCase()
  if (allowed.has(host)) return true
  const bare = bareHostname(host)
  if (allowed.has(bare) || allowed.has(`www.${bare}`)) return true
  const root = registrableDomain(host)
  return allowed.has(root) || allowed.has(`www.${root}`)
}

export function rootHomepageUrl(startUrl: string): string {
  const parsed = new URL(startUrl)
  const root = registrableDomain(parsed.hostname)
  return `${parsed.protocol}//${root}/`
}

export const PRIORITY_PATHS = [
  '/pricing',
  '/plans',
  '/price',
  '/about',
  '/about-us',
  '/company',
  '/product',
  '/products',
  '/features',
  '/solutions',
  '/platform',
  '/customers',
  '/case-studies',
  '/customers/stories',
  '/faq',
  '/faqs',
  '/contact',
  '/contact-us',
  '/blog',
  '/docs',
  '/security',
  '/integrations',
] as const

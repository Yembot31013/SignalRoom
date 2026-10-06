/** Public URL of *this* app. Not Wasender’s API. */

export type OriginEnv = {
  APP_URL?: string
  VERCEL_PROJECT_PRODUCTION_URL?: string
  VERCEL_URL?: string
}

export function whatsappWebhookPath(): string {
  return '/api/webhooks/whatsapp'
}

export function stripTrailingSlash(url: string): string {
  return url.replace(/\/+$/, '')
}

export function publicOrigin(
  source: OriginEnv | NodeJS.ProcessEnv = process.env,
  request?: Request,
): string | null {
  const configured = typeof source.APP_URL === 'string' ? source.APP_URL.trim() : ''
  if (configured) return stripTrailingSlash(configured)

  const production =
    typeof source.VERCEL_PROJECT_PRODUCTION_URL === 'string'
      ? source.VERCEL_PROJECT_PRODUCTION_URL.trim()
      : ''
  if (production) return `https://${production.replace(/^https?:\/\//, '')}`

  const preview = typeof source.VERCEL_URL === 'string' ? source.VERCEL_URL.trim() : ''
  if (preview) return `https://${preview.replace(/^https?:\/\//, '')}`

  if (request) {
    const host = request.headers.get('x-forwarded-host') ?? request.headers.get('host')
    if (host) {
      const proto =
        request.headers.get('x-forwarded-proto') ?? (host.includes('localhost') ? 'http' : 'https')
      return `${proto}://${host}`
    }
  }
  return null
}

export function whatsappWebhookUrl(
  source?: OriginEnv | NodeJS.ProcessEnv,
  request?: Request,
): string | null {
  const origin = publicOrigin(source ?? process.env, request)
  return origin ? `${origin}${whatsappWebhookPath()}` : null
}

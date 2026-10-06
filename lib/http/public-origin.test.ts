import { describe, expect, it } from 'vitest'
import { publicOrigin, whatsappWebhookPath, whatsappWebhookUrl } from '@/lib/http/public-origin'

describe('public origin', () => {
  it('uses APP_URL when set and never treats Wasender as our webhook host', () => {
    const origin = publicOrigin({
      APP_URL: 'https://signalroom.vercel.app/',
      VERCEL_URL: 'wrong.vercel.app',
    })
    expect(origin).toBe('https://signalroom.vercel.app')
    expect(whatsappWebhookUrl({ APP_URL: 'https://signalroom.vercel.app' })).toBe(
      'https://signalroom.vercel.app/api/webhooks/whatsapp',
    )
    expect(whatsappWebhookPath()).toBe('/api/webhooks/whatsapp')
  })

  it('falls back to the Vercel host', () => {
    expect(publicOrigin({ VERCEL_URL: 'signalroom-abc.vercel.app' })).toBe(
      'https://signalroom-abc.vercel.app',
    )
  })

  it('reads forwarded host from the incoming request', () => {
    const request = new Request('http://localhost:3000/api/channels/whatsapp', {
      headers: {
        host: 'signalroom.example',
        'x-forwarded-proto': 'https',
      },
    })
    expect(publicOrigin({}, request)).toBe('https://signalroom.example')
  })
})

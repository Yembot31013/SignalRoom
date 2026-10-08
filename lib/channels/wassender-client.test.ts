import { describe, expect, it } from 'vitest'
import {
  isWassenderConnected,
  listWassenderGroups,
  toWhatsAppChatJids,
} from '@/lib/channels/wassender-client'

describe('toWhatsAppChatJids', () => {
  it('builds both Baileys-style suffixes from a phone handle', () => {
    expect(toWhatsAppChatJids('+2348012345678')).toEqual([
      '2348012345678@s.whatsapp.net',
      '2348012345678@c.us',
    ])
  })

  it('returns empty when there are no digits', () => {
    expect(toWhatsAppChatJids('not-a-number')).toEqual([])
  })
})

describe('wassender client helpers', () => {
  it('treats connected as the only live status', () => {
    expect(isWassenderConnected('connected')).toBe(true)
    expect(isWassenderConnected('CONNECTED')).toBe(true)
    expect(isWassenderConnected('need_scan')).toBe(false)
    expect(isWassenderConnected(undefined)).toBe(false)
  })
})

describe('wassender group parsing', () => {
  it('reads Wasender list shape that uses id instead of jid', async () => {
    const originalFetch = globalThis.fetch
    globalThis.fetch = async () =>
      new Response(
        JSON.stringify({
          success: true,
          data: [
            { id: '120363@g.us', name: 'The Alchemists', imgUrl: null },
            { jid: '999@g.us', name: 'Legacy Shape', size: 42 },
          ],
        }),
        { status: 200, headers: { 'content-type': 'application/json' } },
      ) as Response

    process.env.WASSENDER_API_KEY = 'test-key'
    const { resetEnvCache } = await import('@/lib/env')
    resetEnvCache()
    try {
      const groups = await listWassenderGroups()
      expect(groups[0]).toMatchObject({ jid: '120363@g.us', name: 'The Alchemists' })
      expect(groups[1]).toMatchObject({ jid: '999@g.us', name: 'Legacy Shape', memberCount: 42 })
    } finally {
      globalThis.fetch = originalFetch
      resetEnvCache()
    }
  })
})

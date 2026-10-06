import { describe, expect, it } from 'vitest'
import { wizardDraftInputSchema } from '@/lib/listeners/wizard'
import { isLikelyJsShell } from '@/lib/crawl/detect'
import { getAgentTool } from '@/lib/agent/tools'
import { ensureChannelAdapters, getChannelAdapter } from '@/lib/channels'

describe('wizard step validation', () => {
  it('requires a channel after the first step', () => {
    const parsed = wizardDraftInputSchema.safeParse({
      step: 'connect',
      inheritProjectTargeting: true,
      firstMessage: '',
      name: '',
    })
    expect(parsed.success).toBe(false)
  })

  it('requires a group before review', () => {
    const parsed = wizardDraftInputSchema.safeParse({
      step: 'review',
      channel: 'telegram',
      inheritProjectTargeting: true,
      firstMessage: 'Hello everyone, listening in and happy to help on fleet ops.',
      name: 'Lagos Founders',
    })
    expect(parsed.success).toBe(false)
  })
})

describe('crawl js-shell detection', () => {
  it('flags empty client-rendered shells', () => {
    expect(isLikelyJsShell('<html><body><div id="root"></div><script src="/app.js"></script></body></html>')).toBe(
      true,
    )
  })

  it('accepts real HTML content', () => {
    expect(
      isLikelyJsShell(
        '<html><body><h1>Kilo Business</h1><p>Fleet software for courier companies across Lagos with live rider tracking and proof of delivery.</p></body></html>',
      ),
    ).toBe(false)
  })
})

describe('registries', () => {
  it('exposes searchProjectDocs as a named tool', () => {
    expect(getAgentTool('searchProjectDocs', { workspaceId: 'ws_1', listenerId: 'lsn_1' })?.name).toBe(
      'searchProjectDocs',
    )
  })

  it('registers whatsapp and telegram adapters', () => {
    ensureChannelAdapters()
    expect(getChannelAdapter('whatsapp').channel).toBe('whatsapp')
    expect(getChannelAdapter('telegram').channel).toBe('telegram')
  })
})

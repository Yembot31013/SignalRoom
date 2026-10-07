import { describe, expect, it } from 'vitest'
import { leadHasInboundReply } from '@/lib/schedule/quiet-followups'
import type { Lead } from '@/lib/schemas'

describe('deliver-send helpers', () => {
  it('cancels follow-up path when lead already replied', () => {
    const lead = {
      messages: [
        { id: '1', sender: 'agent', text: 'hi', time: '2026-10-01T00:00:00.000Z' },
        { id: '2', sender: 'lead', text: 'ok', time: '2026-10-02T00:00:00.000Z' },
      ],
    } as Lead
    expect(leadHasInboundReply(lead)).toBe(true)
  })
})

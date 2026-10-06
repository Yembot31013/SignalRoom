import { describe, expect, it } from 'vitest'
import { lintOutreachDraft } from '@/lib/agent/safety-lint'

describe('outreach safety lint', () => {
  it('allows a helpful group intro', () => {
    const result = lintOutreachDraft(
      'Hey folks — happy to share how we keep rider assignment in one place if that is useful. No pitch, just here to listen.',
      'group',
    )
    expect(result.ok).toBe(true)
  })

  it('blocks salesy in-group copy', () => {
    const result = lintOutreachDraft(
      'Buy now and book a call for guaranteed results. Check out my product.',
      'group',
    )
    expect(result.ok).toBe(false)
    if (!result.ok) {
      expect(result.flags.length).toBeGreaterThan(0)
    }
  })
})

import { describe, expect, it } from 'vitest'
import { lintOutreachDraft } from '@/lib/agent/safety-lint'

describe('outreach safety lint', () => {
  it('blocks every group-bound draft', () => {
    const result = lintOutreachDraft(
      'Hey folks — happy to share how we keep rider assignment in one place if that is useful. No pitch, just here to listen.',
      'group',
    )
    expect(result.ok).toBe(false)
  })

  it('allows a careful 1:1 draft', () => {
    const result = lintOutreachDraft(
      'Hi Ada, saw your note about late POD proof. Happy to share how we keep assignment in one place if useful.',
      'direct',
    )
    expect(result.ok).toBe(true)
  })

  it('blocks em dashes and WhatsApp media stubs on direct drafts', () => {
    expect(lintOutreachDraft('Hi Ada — quick note.', 'direct').ok).toBe(false)
    expect(lintOutreachDraft('Following up on <Media omitted>', 'direct').ok).toBe(false)
  })

  it('blocks salesy direct copy', () => {
    const result = lintOutreachDraft(
      'Buy now and book a call for guaranteed results. Check out my product.',
      'direct',
    )
    expect(result.ok).toBe(false)
    if (!result.ok) {
      expect(result.flags.length).toBeGreaterThan(0)
    }
  })

  it('blocks a draft that says it is an AI', () => {
    const result = lintOutreachDraft(
      "Hi Ada, I'm an AI assistant. I can send a short video.",
      'direct',
    )
    expect(result.ok).toBe(false)
  })

  it('blocks stiff email sign-offs on direct drafts', () => {
    const result = lintOutreachDraft(
      'Hi Ada, saw your note about late POD. Happy to share how we handle it.\n\nBest regards,\nDaniela',
      'direct',
    )
    expect(result.ok).toBe(false)
  })

  it('blocks overlong drafts and bare video markers', () => {
    expect(lintOutreachDraft('x'.repeat(500), 'direct').ok).toBe(false)
    expect(lintOutreachDraft('[Video]', 'direct').ok).toBe(false)
    expect(lintOutreachDraft('[Video] Short caption here.', 'direct').ok).toBe(true)
  })

  it('blocks calendar URLs when disallowCalendar is set', () => {
    expect(
      lintOutreachDraft('Hi Ada, book here https://calendly.com/x', 'direct', {
        disallowCalendar: true,
      }).ok,
    ).toBe(false)
  })
})

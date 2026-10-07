import { describe, expect, it } from 'vitest'
import {
  composeHeuristicOutreachDraft,
  firstName,
  outreachVoiceInstructions,
} from '@/lib/agent/outreach-voice'

describe('outreach voice', () => {
  it('keeps first DM short with connect + value + soft CTA', () => {
    const draft = composeHeuristicOutreachDraft({
      memberName: 'Eze Echesi',
      pain: 'untracked refill orders',
      signalQuote: 'IBETO runs round-the-clock terminal work',
      offerLine: 'we help Nigerian teams dispatch riders and see each drop live',
      softAsset: 'a free one-page rider tracking checklist',
      stage: 'first',
    })
    expect(draft).toContain('Hi Eze')
    expect(draft).toContain('IBETO')
    expect(draft.toLowerCase()).toContain('checklist')
    expect(draft).not.toMatch(/https?:\/\//)
    expect(draft.split('\n').length).toBeLessThanOrEqual(5)
  })

  it('follow-up stays light and still avoids calendar', () => {
    const draft = composeHeuristicOutreachDraft({
      memberName: 'Eze',
      pain: 'rider tracking',
      stage: 'followup',
      bookingLink: 'https://calendar.example/demo',
    })
    expect(draft.toLowerCase()).toContain('follow-up')
    expect(draft).not.toContain('calendar.example')
  })

  it('reply stage may include booking after interest', () => {
    const draft = composeHeuristicOutreachDraft({
      memberName: 'Eze',
      pain: 'rider tracking',
      stage: 'reply',
      offerLine: 'plans for Nigerian fleets',
      bookingLink: 'https://calendar.app.google/demo',
    })
    expect(draft).toContain('https://calendar.app.google/demo')
    expect(draft.toLowerCase()).toContain('glad')
  })

  it('exports channel voice rules for prompts', () => {
    expect(outreachVoiceInstructions('whatsapp')).toContain('WhatsApp')
    expect(outreachVoiceInstructions('telegram')).toContain('calendar')
  })

  it('avoids using raw phone handles as names', () => {
    expect(firstName('+2348012345678')).toBe('there')
  })
})

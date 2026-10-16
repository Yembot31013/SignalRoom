import { describe, expect, it } from 'vitest'
import {
  composeHeuristicOutreachDraft,
  firstName,
  humanizeOfferLine,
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
    expect(draft.toLowerCase()).toContain('reply and i will send')
    expect(draft).not.toMatch(/https?:\/\//)
    expect(draft.split('\n').length).toBeLessThanOrEqual(5)
  })

  it('prefers role + company hook when grounded', () => {
    const draft = composeHeuristicOutreachDraft({
      memberName: 'Ada Okonkwo',
      pain: 'manual follow-ups',
      company: 'Rotation Machines',
      role: 'Head of Sales',
      stage: 'first',
      softAsset: 'a short one-pager',
    })
    expect(draft).toContain("you're Head of Sales at Rotation Machines")
    expect(draft.toLowerCase()).toContain('no obligation')
  })

  it('follow-up stays light and still avoids calendar', () => {
    const draft = composeHeuristicOutreachDraft({
      memberName: 'Eze',
      pain: 'rider tracking',
      stage: 'followup',
      bookingLink: 'https://calendar.example/demo',
    })
    expect(draft.toLowerCase()).toContain('follow-up')
    expect(draft.toLowerCase()).toContain('worth a quick reply')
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
    expect(draft.toLowerCase()).toContain('ideas')
  })

  it('exports channel voice rules for prompts', () => {
    expect(outreachVoiceInstructions('whatsapp')).toContain('WhatsApp')
    expect(outreachVoiceInstructions('telegram')).toContain('calendar')
    expect(outreachVoiceInstructions('whatsapp').toLowerCase()).toContain('soft cta')
    expect(outreachVoiceInstructions('whatsapp').toLowerCase()).toContain('length budget')
    expect(outreachVoiceInstructions('whatsapp').toLowerCase()).toContain('rewrite')
  })

  it('avoids using raw phone handles as names', () => {
    expect(firstName('+2348012345678')).toBe('there')
  })

  it('rewrites long brief offers into a short chat value line', () => {
    const offer =
      'Kilo Business is fleet dispatch software for courier and logistics companies in Nigeria: public request links, rider assignment, live tracking.'
    const human = humanizeOfferLine(offer)
    expect(human.toLowerCase()).toContain('kilo business')
    expect(human.toLowerCase()).toContain('fleet dispatch')
    expect(human.length).toBeLessThanOrEqual(120)
    expect(human).not.toMatch(/…/)
    expect(human.toLowerCase()).not.toContain('public request links')

    const draft = composeHeuristicOutreachDraft({
      memberName: 'A.D.C Logistic And Transport',
      pain: 'Iyana-Ipaja to Ajah and lekki Dm with price and location',
      signalQuote: 'Iyana-Ipaja to Ajah and lekki Dm with price and location',
      offerLine: offer,
      stage: 'first',
    })
    expect(draft.toLowerCase()).toContain('fleet dispatch')
    expect(draft).not.toMatch(/tracki…/i)
    expect(draft).not.toMatch(/\w{4,}…/)
    expect(draft.length).toBeLessThanOrEqual(450)
  })
})

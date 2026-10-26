import { describe, expect, it } from 'vitest'
import {
  composeHeuristicOutreachDraft,
  firstName,
  humanizeOfferLine,
  outreachRoleVoiceHints,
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
    expect(draft.toLowerCase()).toMatch(/ibeto|fleet|courier|ops|pain|reply|curious|worth|open to|happy to|confirm/)
    expect(draft).not.toMatch(/https?:\/\//)
    expect(draft.split('\n').length).toBeLessThanOrEqual(5)
  })

  it('does not stamp the same one-pager closer on every lead', () => {
    const names = ['Ada', 'Ben', 'Chi', 'Dee', 'Efe', 'Fola']
    const closers = names.map((name) => {
      const draft = composeHeuristicOutreachDraft({
        memberName: name,
        pain: `${name} route pain`,
        signalQuote: `${name} to VI`,
        offerLine: 'Kilo Business helps fleets run cleaner dispatch',
        stage: 'first',
      })
      const lines = draft.split('\n')
      return lines[lines.length - 1] ?? ''
    })
    const unique = new Set(closers.map((line) => line.toLowerCase()))
    expect(unique.size).toBeGreaterThan(1)
    expect(
      closers.every((line) =>
        /reply and i will send a short one-pager\. no obligation/i.test(line),
      ),
    ).toBe(false)
  })

  it('talks to fleet leads like a peer — confirm, don’t restate the obvious', () => {
    const draft = composeHeuristicOutreachDraft({
      memberName: 'Teemah Accessories and logistics',
      pain: 'Check dm',
      signalQuote: 'Check dm',
      signalRole: 'fleet',
      offerLine:
        'Kilo Business is fleet dispatch software for courier and logistics companies in Nigeria: public request links, rider assignment, live tracking.',
      softAsset: 'a short one-pager',
      stage: 'first',
    })
    expect(draft.toLowerCase()).not.toMatch(/saw your note about check dm/)
    expect(draft.toLowerCase()).not.toMatch(/public request links/)
    expect(draft.toLowerCase()).not.toMatch(/reply and i will send a short one-pager/)
    expect(draft.toLowerCase()).toMatch(/fleet|courier|ops|dispatch|riders/)
    expect(draft.toLowerCase()).toMatch(/still|confirm|right person|yes\/no|if yes/)
    expect(draft.length).toBeLessThanOrEqual(420)
  })

  it('prefers role + company hook when grounded (non-fleet)', () => {
    const draft = composeHeuristicOutreachDraft({
      memberName: 'Ada Okonkwo',
      pain: 'manual follow-ups',
      company: 'Rotation Machines',
      role: 'Head of Sales',
      stage: 'first',
      softAsset: 'a short one-pager',
    })
    expect(draft).toContain("you're Head of Sales at Rotation Machines")
    expect(draft.toLowerCase()).toMatch(/reply|curious|worth|open to|happy to|peek|pain|chat/)
  })

  it('shipper follow-up asks for the contact and ignores the pitch video', () => {
    const draft = composeHeuristicOutreachDraft({
      memberName: 'Chioma',
      pain: 'Mile 2 to Epe',
      signalQuote: 'Mile 2 to Epe. Any rider please Dm',
      signalRole: 'shipper',
      stage: 'followup',
      offerLine: 'fleet dispatch software with live tracking',
      softAsset: 'a short ~2 min pitch video',
      bookingLink: 'https://calendar.example/demo',
    })
    expect(draft.toLowerCase()).toMatch(/rider|number|contact/)
    expect(draft.toLowerCase()).not.toMatch(/pitch video|clip|software|calendar\.example/)
  })

  it('follow-up stays light and still avoids calendar', () => {
    const draft = composeHeuristicOutreachDraft({
      memberName: 'Eze',
      pain: 'rider tracking',
      stage: 'followup',
      bookingLink: 'https://calendar.example/demo',
    })
    expect(draft.toLowerCase()).toMatch(/bump|follow|yes or no|close this out|pass|still on your plate/)
    expect(draft).not.toContain('calendar.example')
  })

  it('reply stage holds booking until includeBooking — prefers soft asset first', () => {
    const withoutBooking = composeHeuristicOutreachDraft({
      memberName: 'Eze',
      pain: 'rider tracking',
      stage: 'reply',
      offerLine: 'plans for Nigerian fleets',
      bookingLink: 'https://calendar.app.google/demo',
      softAsset: 'a short ~2 min pitch video',
    })
    expect(withoutBooking).not.toContain('calendar.app.google')
    expect(withoutBooking.toLowerCase()).toMatch(/pitch video|clip|glad/)

    const withBooking = composeHeuristicOutreachDraft({
      memberName: 'Eze',
      pain: 'rider tracking',
      stage: 'reply',
      offerLine: 'plans for Nigerian fleets',
      bookingLink: 'https://calendar.app.google/demo',
      includeBooking: true,
      softAsset: 'a short ~2 min pitch video',
    })
    expect(withBooking).toContain('https://calendar.app.google/demo')
    expect(withBooking.toLowerCase()).toContain('glad')
  })

  it('keeps the general prompt role-agnostic; fleet rules are opt-in', () => {
    expect(outreachVoiceInstructions('whatsapp')).toContain('WhatsApp')
    expect(outreachVoiceInstructions('telegram')).toContain('calendar')
    expect(outreachVoiceInstructions('whatsapp').toLowerCase()).toContain('soft cta')
    expect(outreachVoiceInstructions('whatsapp').toLowerCase()).toMatch(/representative/)
    expect(outreachVoiceInstructions('whatsapp').toLowerCase()).toMatch(/never say you are an ai/)
    expect(outreachVoiceInstructions('whatsapp').toLowerCase()).toMatch(/would that be helpful/)
    expect(outreachVoiceInstructions('whatsapp').toLowerCase()).not.toContain('fleet / logistics')
    expect(outreachRoleVoiceHints('fleet').toLowerCase()).toMatch(/do not quote|group message/)
    expect(
      outreachVoiceInstructions('whatsapp', { signalRole: 'fleet' }).toLowerCase(),
    ).toMatch(/do not quote|group message/)
    expect(outreachRoleVoiceHints('shipper')).toMatch(/shipper/i)
    expect(outreachRoleVoiceHints(undefined)).toBe('')
  })

  it('avoids using raw phone handles as names', () => {
    expect(firstName('+2348012345678')).toBe('there')
  })

  it('rewrites long brief offers into a short chat value line', () => {
    const offer =
      'Kilo Business is fleet dispatch software for courier and logistics companies in Nigeria: public request links, rider assignment, live tracking.'
    const human = humanizeOfferLine(offer)
    expect(human.toLowerCase()).toMatch(/fleet dispatch|help/)
    expect(human.length).toBeLessThanOrEqual(100)
    expect(human).not.toMatch(/…/)
    expect(human.toLowerCase()).not.toContain('public request links')

    const draft = composeHeuristicOutreachDraft({
      memberName: 'A.D.C Logistic And Transport',
      pain: 'Iyana-Ipaja to Ajah and lekki Dm with price and location',
      signalQuote: 'Iyana-Ipaja to Ajah and lekki Dm with price and location',
      signalRole: 'fleet',
      offerLine: offer,
      stage: 'first',
    })
    expect(draft.toLowerCase()).toMatch(/fleet|courier|dispatch/)
    expect(draft).not.toMatch(/tracki…/i)
    expect(draft).not.toMatch(/\w{4,}…/)
    expect(draft.length).toBeLessThanOrEqual(420)
  })
})

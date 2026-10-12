import { describe, expect, it } from 'vitest'
import { classifySignalRole } from '@/lib/agent/signal-role'

describe('classifySignalRole', () => {
  it('treats bare origin→destination posts as shippers, not fleets', () => {
    expect(classifySignalRole(['Abule egba to lekki to be delivered before 12pm'])).toBe(
      'shipper',
    )
    expect(classifySignalRole(['Mile 2 to Epe...', 'Any rider please Dm'])).toBe('shipper')
    expect(classifySignalRole(['Abeg who does interstate deliveries', 'Ayobo to epe'])).toBe(
      'shipper',
    )
  })

  it('detects fleet / capacity offers', () => {
    expect(
      classifySignalRole([
        "We're available for all your Abuja deliveries. Kindly reach out to us at Gidiswift Logistics.",
      ]),
    ).toBe('fleet')
    expect(classifySignalRole(['We are available for your ibeju-lekki jobs.'])).toBe('fleet')
  })

  it('prefers fleet when capacity language beats a route line', () => {
    expect(
      classifySignalRole([
        'We are available for your ibeju-lekki jobs.',
        'Please send us to ibeju-lekki from ojodu',
      ]),
    ).toBe('fleet')
  })

  it('returns unclear when there is no logistics signal', () => {
    expect(classifySignalRole(["That's a great job"])).toBe('unclear')
    expect(classifySignalRole([])).toBe('unclear')
  })

  it('does not treat bare logistics + rider ask as a fleet software ICP', () => {
    expect(
      classifySignalRole(['Need logistics rider Ajegunle to Mile 2']),
    ).toBe('shipper')
    expect(
      classifySignalRole(['Need logistics rider', 'Ajegunle to Mile 2', 'Any rider please']),
    ).toBe('shipper')
  })
})

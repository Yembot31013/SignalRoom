import { describe, expect, it } from 'vitest'
import {
  classifySignalRole,
  formatSignalRoleLabel,
  looksLikeGroupManagement,
  looksLikeGroupStaffContent,
  looksLikeLogisticsBrandName,
} from '@/lib/agent/signal-role'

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
    expect(classifySignalRole(['Need logistics rider Ajegunle to Mile 2'])).toBe('shipper')
    expect(
      classifySignalRole(['Need logistics rider', 'Ajegunle to Mile 2', 'Any rider please']),
    ).toBe('shipper')
  })

  it('labels named logistics companies as fleet even on route / rider-at posts', () => {
    expect(
      classifySignalRole(
        ['Rider at Ayobo send us to lyana paja Agege Ogba Berger Opic Wawa Arepo Magboro'],
        { name: 'Yogi Express Logistics' },
      ),
    ).toBe('fleet')
    expect(
      classifySignalRole(
        ['Send me Lagos island to anywhere Rider at Lagos island / balogun market'],
        { name: 'Lulu_dels-logistics' },
      ),
    ).toBe('fleet')
    expect(
      classifySignalRole(
        ['If you have early morning pickup tomorrow from island to the mainland please send me'],
        { name: 'Esther (PERFECT E LOGISTICS)' },
      ),
    ).toBe('fleet')
  })

  it('keeps personal brands / SMEs as shippers on bare route posts', () => {
    expect(
      classifySignalRole(['Abule egba to oshodi and ogudu'], {
        name: 'Gl fragrances Georgesluxury',
      }),
    ).toBe('shipper')
  })

  it('uses multiple messages when name alone is ambiguous', () => {
    expect(
      classifySignalRole(
        [
          'Ikeja to VI',
          "We're available for your Lagos deliveries — kindly reach out to us",
        ],
        { name: 'Ada' },
      ),
    ).toBe('fleet')
  })
})

describe('looksLikeLogisticsBrandName', () => {
  it('detects Logistics / Express style names', () => {
    expect(looksLikeLogisticsBrandName('Yogi Express Logistics')).toBe(true)
    expect(looksLikeLogisticsBrandName('PERFECT E LOGISTICS')).toBe(true)
    expect(looksLikeLogisticsBrandName('Gl fragrances')).toBe(false)
  })
})

describe('looksLikeGroupManagement', () => {
  it('flags management / admin display names', () => {
    expect(looksLikeGroupManagement('Gofernets Management')).toBe(true)
    expect(looksLikeGroupManagement('Group Admin')).toBe(true)
    expect(looksLikeGroupManagement('Favour Chizobar')).toBe(false)
  })
})

describe('formatSignalRoleLabel', () => {
  it('uses friendly operator labels', () => {
    expect(formatSignalRoleLabel('fleet')).toBe('Provider')
    expect(formatSignalRoleLabel('provider')).toBe('Provider')
    expect(formatSignalRoleLabel('shipper')).toBe('Requester')
    expect(formatSignalRoleLabel('requester')).toBe('Requester')
    expect(formatSignalRoleLabel('unclear')).toBe('Not sure yet')
    expect(formatSignalRoleLabel(undefined)).toBe('Not sure yet')
  })
})

describe('looksLikeGroupStaffContent', () => {
  it('flags Gofernets welcome/onboarding staff posts', () => {
    expect(
      looksLikeGroupStaffContent(
        [
          'Welcome to Gofernets Lagos! To start receiving delivery jobs, Install App, Onboard vehicle docs. Need Help? Message support',
        ],
        { groupName: 'Gofernets™' },
      ),
    ).toBe(true)
  })

  it('ignores normal ride-seek posts', () => {
    expect(
      looksLikeGroupStaffContent(['Mushin to Ota tomorrow. Please DM.'], {
        groupName: 'Gofernets™',
      }),
    ).toBe(false)
  })
})

import { describe, expect, it } from 'vitest'
import { dash, initials, timeAgo, whyLeadFitsLine } from './display'

describe('inbox display helpers', () => {
  it('shows dashes for empty metadata', () => {
    expect(dash('')).toBe('---')
    expect(dash('  ')).toBe('---')
    expect(dash(undefined)).toBe('---')
    expect(dash('Ops Lead')).toBe('Ops Lead')
  })

  it('builds initials', () => {
    expect(initials('Adaeze Nwosu')).toBe('AN')
    expect(initials('')).toBe('??')
  })

  it('formats relative time', () => {
    const now = new Date('2026-10-08T12:00:00.000Z')
    expect(timeAgo(now.toISOString(), now)).toBe('just now')
    expect(timeAgo(new Date(now.getTime() - 5 * 60_000).toISOString(), now)).toBe('5m ago')
  })

  it('builds why-this-lead-fits copy', () => {
    expect(
      whyLeadFitsLine({
        company: 'QuickChow',
        role: 'Founder',
        listenerName: 'Lagos Founders',
      }),
    ).toContain('QuickChow')
    expect(whyLeadFitsLine({ listenerName: 'Fleet Ops' })).toContain('Fleet Ops')
  })
})

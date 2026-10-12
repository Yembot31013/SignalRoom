import { describe, expect, it } from 'vitest'
import { dash, initials, mindTimestampLine, timeAgo, whyLeadFitsLine } from './display'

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

  it('builds Mind added/updated line without raw ISO', () => {
    const now = new Date('2026-10-08T12:00:00.000Z')
    const added = new Date(now.getTime() - 2 * 3600_000).toISOString()
    const updated = new Date(now.getTime() - 30_000).toISOString()
    const line = mindTimestampLine({ mindAddedAt: added, aiMindUpdatedAt: updated, now })
    expect(line?.label).toBe('Added 2h ago · Updated just now')
    expect(line?.title).not.toMatch(/T\d{2}:/)
    expect(mindTimestampLine({})).toBeNull()
    expect(
      mindTimestampLine({ mindAddedAt: added, aiMindUpdatedAt: added, now })?.label,
    ).toBe('Added 2h ago')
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

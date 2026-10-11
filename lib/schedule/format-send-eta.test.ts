import { describe, expect, it } from 'vitest'
import { formatSendEta } from '@/lib/schedule/format-send-eta'

describe('formatSendEta', () => {
  const now = new Date('2026-10-07T12:00:00.000Z')

  it('formats minutes and hours ahead calmly', () => {
    const mins = formatSendEta('2026-10-07T12:45:00.000Z', now)
    expect(mins.kind).toBe('future')
    expect(mins.shortLabel).toBe('Sends in 45m')
    expect(mins.label).toMatch(/45 minutes/)

    const hours = formatSendEta('2026-10-07T14:00:00.000Z', now)
    expect(hours.shortLabel).toBe('Sends in 2h')
    expect(hours.label).toMatch(/2 hours/)
  })

  it('marks just-opened windows as due (not delivered yet)', () => {
    const due = formatSendEta('2026-10-07T11:59:00.000Z', now)
    expect(due.kind).toBe('due')
    expect(due.shortLabel).toMatch(/Due now/i)
    expect(due.label).toMatch(/not delivered/i)
  })

  it('marks long-overdue windows as retrying, not already sent', () => {
    const overdue = formatSendEta('2026-10-07T11:00:00.000Z', now)
    expect(overdue.kind).toBe('due')
    expect(overdue.shortLabel).toMatch(/retrying/i)
    expect(overdue.label).toMatch(/not delivered yet/i)
  })

  it('handles invalid timestamps', () => {
    const bad = formatSendEta('not-a-date', now)
    expect(bad.kind).toBe('invalid')
    expect(bad.shortLabel).toBe('Scheduled')
  })
})

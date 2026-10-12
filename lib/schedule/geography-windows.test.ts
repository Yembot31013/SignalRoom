import { describe, expect, it } from 'vitest'
import {
  buildWindowsFromGeographies,
  resolveRecipientZone,
} from '@/lib/schedule/geography-windows'
import { nextSendSlot } from '@/lib/schedule/next-slot'

describe('geography windows', () => {
  it('builds unique windows from covered markets', () => {
    const windows = buildWindowsFromGeographies(['Lagos', 'Nigeria', 'Accra', 'Kenya'])
    const zones = windows.map((row) => row.timeZone)
    expect(zones).toContain('Africa/Lagos')
    expect(zones).toContain('Africa/Accra')
    expect(zones).toContain('Africa/Nairobi')
    expect(new Set(zones).size).toBe(zones.length)
  })

  it('defaults when geography is unknown', () => {
    const windows = buildWindowsFromGeographies(['Mars Colony'])
    expect(windows[0]?.timeZone).toBe('Africa/Lagos')
  })

  it('picks Nigeria window from +234 handle', () => {
    const windows = buildWindowsFromGeographies(['Nigeria', 'UK'])
    const picked = resolveRecipientZone({ windows, phone: '2348109200959' })
    expect(picked.timeZone).toBe('Africa/Lagos')
  })
})

describe('nextSendSlot', () => {
  it('returns an ISO timestamp in the future or near-now inside window', () => {
    const windows = buildWindowsFromGeographies(['Nigeria'])
    const slot = nextSendSlot({
      windows,
      phone: '234801',
      from: new Date('2026-10-07T08:00:00.000Z'),
    })
    expect(Number.isNaN(Date.parse(slot))).toBe(false)
    expect(Date.parse(slot)).toBeGreaterThanOrEqual(Date.parse('2026-10-07T08:00:00.000Z'))
  })

  it('places low urgency later in an upcoming window than high', () => {
    const windows = buildWindowsFromGeographies(['Nigeria'])
    // Tuesday 06:00 UTC — before Lagos morning window
    const from = new Date('2026-10-06T05:00:00.000Z')
    const high = Date.parse(
      nextSendSlot({ windows, phone: '234801', from, urgency: 'high' }),
    )
    const low = Date.parse(nextSendSlot({ windows, phone: '234801', from, urgency: 'low' }))
    expect(low).toBeGreaterThan(high)
  })
})

import { describe, expect, it } from 'vitest'
import { extractPurposeOverlay } from './purpose-overlay'

const SAMPLE = `Monitor the connected Telegram logistics group and identify potential Kilo Business customers.

The main target is a logistics or dispatch business owner.

Prioritize people who show evidence that they:

* Own or operate a logistics/dispatch business
* Manage multiple riders or a delivery fleet
* Regularly coordinate pickups and deliveries

DO NOT target ordinary individual riders, motorcycle owners looking for jobs.

IMPORTANT EXCLUSION: Do not target Gofernets itself, its administrators, or anyone promoting Gofernets.
`

describe('extractPurposeOverlay', () => {
  it('pulls positive bullets and exclusion lines into chips', () => {
    const overlay = extractPurposeOverlay(SAMPLE)
    expect(overlay.positiveCriteria.some((chip) => /logistics\/dispatch/i.test(chip))).toBe(true)
    expect(overlay.positiveCriteria.some((chip) => /multiple riders/i.test(chip))).toBe(true)
    expect(overlay.negativeExclusions.some((chip) => /ordinary individual riders/i.test(chip))).toBe(
      true,
    )
    expect(overlay.negativeExclusions.some((chip) => /Gofernets/i.test(chip))).toBe(true)
  })

  it('returns empty for blank purpose', () => {
    expect(extractPurposeOverlay('   ')).toEqual({
      positiveCriteria: [],
      negativeExclusions: [],
    })
  })
})

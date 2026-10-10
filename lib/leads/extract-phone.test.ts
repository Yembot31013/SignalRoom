import { describe, expect, it } from 'vitest'
import { extractPhoneCandidates, normalizePhoneHandle } from '@/lib/leads/extract-phone'

describe('extractPhoneCandidates', () => {
  it('normalizes Nigerian local mobiles to 234…', () => {
    expect(extractPhoneCandidates('Call him on 08012345678')).toEqual(['2348012345678'])
  })

  it('keeps international numbers and dedupes', () => {
    expect(extractPhoneCandidates('+234 801 234 5678 / 2348012345678')).toEqual([
      '2348012345678',
    ])
  })

  it('ignores short numeric noise', () => {
    expect(extractPhoneCandidates('Order #2024 for room 12')).toEqual([])
  })
})

describe('normalizePhoneHandle', () => {
  it('strips non-digits and expands local NG', () => {
    expect(normalizePhoneHandle('0803-111-2222')).toBe('2348031112222')
  })
})

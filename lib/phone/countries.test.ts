import { describe, expect, it } from 'vitest'
import {
  PHONE_COUNTRIES,
  normalizeNationalNumber,
  toE164,
  defaultPhoneCountry,
  filterPhoneCountries,
} from '@/lib/phone/countries'

describe('phone e164 helpers', () => {
  it('strips leading zeros and punctuation from national numbers', () => {
    expect(normalizeNationalNumber('0803 123 4567')).toBe('8031234567')
  })

  it('builds Nigeria E.164', () => {
    const ng = defaultPhoneCountry()
    expect(ng.iso).toBe('NG')
    expect(toE164(ng, '8031234567')).toBe('+2348031234567')
    expect(toE164(ng, '12')).toBeNull()
  })

  it('includes a full country catalog and searchable filter', () => {
    expect(PHONE_COUNTRIES.length).toBeGreaterThan(100)
    expect(filterPhoneCountries('nig').some((row) => row.iso === 'NG')).toBe(true)
    expect(filterPhoneCountries('+44').some((row) => row.iso === 'GB')).toBe(true)
  })
})

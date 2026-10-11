import { describe, expect, it } from 'vitest'
import {
  expandQueryVariants,
  phonesMatch,
  textMatchesQuery,
} from '@/lib/search/query-match'

describe('query-match', () => {
  it('matches phone digits across formatting', () => {
    expect(phonesMatch('2349152696470', '+234 915 269 6470')).toBe(true)
    expect(textMatchesQuery('member 2349152696470', '2349152696470')).toBe(true)
    expect(textMatchesQuery('+234 915 269 6470', '2349152696470')).toBe(true)
  })

  it('matches fuzzy name stems like clement ↔ clemento', () => {
    expect(textMatchesQuery('Clemento Logistics flyer', 'clement')).toBe(true)
    expect(textMatchesQuery('hello from clement', 'clemento')).toBe(true)
    expect(expandQueryVariants('clemento guy')).toEqual(
      expect.arrayContaining(['clemento guy', 'clemento', 'clement']),
    )
  })
})

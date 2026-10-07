import { describe, expect, it } from 'vitest'
import { emptyProjectDocs } from '@/lib/docs/empty'
import {
  applyListNote,
  applyStringNote,
  emptyListFields,
  emptyStringFields,
  researchGapFields,
} from '@/lib/onboarding/notes'

describe('research notes', () => {
  it('fills a field from evidence and ignores empty invents', () => {
    const seed = emptyProjectDocs('https://acme.test')
    const skipped = applyStringNote(seed, 'commercial.pricing', '   ')
    expect(skipped.commercial.pricing.value).toBe('')
    const next = applyStringNote(seed, 'commercial.pricing', 'From $49 / branch')
    expect(next.commercial.pricing.value).toBe('From $49 / branch')
    expect(next.commercial.pricing.source).toBe('ai')
    expect(seed.commercial.pricing.value).toBe('')
    const listed = applyListNote(next, 'icp.painTriggers', ['missed drop-offs'])
    expect(listed.icp.painTriggers).toEqual(['missed drop-offs'])
    expect(emptyStringFields(listed).includes('commercial.pricing')).toBe(false)
  })

  it('tracks empty list gaps so markets and competitors stay in the hunt', () => {
    const seed = emptyProjectDocs('https://acme.test')
    expect(emptyListFields(seed)).toContain('company.markets')
    expect(emptyListFields(seed)).toContain('company.competitors')
    expect(emptyListFields(seed)).toContain('icp.decisionMakers')
    expect(researchGapFields(seed)).toContain('company.markets')
    expect(researchGapFields(seed)).toContain('commercial.pricing')
    const withMarkets = applyListNote(seed, 'company.markets', ['Lagos logistics'])
    expect(emptyListFields(withMarkets)).not.toContain('company.markets')
    expect(researchGapFields(withMarkets)).not.toContain('company.markets')
  })
})

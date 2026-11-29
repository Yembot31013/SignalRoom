import { describe, expect, it } from 'vitest'
import { emptyProjectDocs } from '@/lib/docs/empty'
import {
  resolveSalesOsStage,
  salesOsInstructions,
  softChallengerEnabled,
  verifiedProofClaims,
} from '@/lib/agent/sales-os'

describe('sales-os', () => {
  it('maps outreach stages to cadence labels', () => {
    expect(resolveSalesOsStage('first')).toBe('first')
    expect(resolveSalesOsStage('followup')).toBe('quiet')
    expect(resolveSalesOsStage('reply')).toBe('engaged')
    expect(resolveSalesOsStage('booking')).toBe('booking')
  })

  it('only surfaces Verified proof claims', () => {
    const docs = emptyProjectDocs('https://example.com')
    docs.product.proofClaims = [
      { claim: 'Cut dispatch time 40%', status: 'Verified' },
      { claim: 'Maybe 2x revenue', status: 'Inferred' },
      { claim: 'Unknown metric', status: 'Unknown' },
    ]
    expect(verifiedProofClaims(docs)).toEqual(['Cut dispatch time 40%'])
    expect(salesOsInstructions({ docs, stage: 'first' })).toMatch(/Cut dispatch time 40%/)
  })

  it('keeps soft Challenger off by default without bloat', () => {
    const docs = emptyProjectDocs('https://example.com')
    expect(softChallengerEnabled(docs)).toBe(false)
    const off = salesOsInstructions({ docs, stage: 'first' })
    expect(off).toMatch(/Cadence=first/)
    expect(off).not.toMatch(/Soft Challenger/i)
    expect(off).toMatch(/Objections/)
  })

  it('moves to a session once the pitch video is already sent', () => {
    const text = salesOsInstructions({ stage: 'engaged', videoDelivered: true })
    expect(text).toMatch(/do not send another/i)
    expect(text).toMatch(/book a session/i)
    expect(text.toLowerCase()).not.toMatch(/prefer video/)
  })

  it('keeps the pitch clip off a requester cadence', () => {
    const legacy = salesOsInstructions({ stage: 'quiet', signalRole: 'shipper' })
    const modern = salesOsInstructions({ stage: 'quiet', signalRole: 'requester' })
    expect(legacy.toLowerCase()).toMatch(/number|contact|help/)
    expect(modern.toLowerCase()).toMatch(/number|contact|help/)
    expect(legacy.toLowerCase()).not.toMatch(/offer a short clip|video before calendar/)
    expect(modern.toLowerCase()).not.toMatch(/offer a short clip|video before calendar/)
  })

  it('injects insightHook only when soft Challenger is enabled', () => {
    const docs = emptyProjectDocs('https://example.com')
    docs.playbook.softChallengerEnabled = true
    docs.voice.insightHook = {
      value: 'Most teams lose deals in the silent follow-up gap',
      source: 'user',
    }
    const on = salesOsInstructions({ docs, stage: 'first' })
    expect(on).toMatch(/silent follow-up gap/i)
    expect(on).toMatch(/never hard take-control/i)
  })
})

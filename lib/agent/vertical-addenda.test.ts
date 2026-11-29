import { describe, expect, it } from 'vitest'
import { emptyProjectDocs } from '@/lib/docs/empty'
import {
  genericFillMindAddenda,
  logisticsListenerAddenda,
  workspaceLooksLogistics,
} from '@/lib/agent/vertical-addenda'
import type { TargetingScope } from '@/lib/schemas'

describe('workspaceLooksLogistics', () => {
  it('is false for empty / unrelated docs', () => {
    const docs = emptyProjectDocs('https://example.com')
    docs.company.industry = { value: 'HR software', source: 'user' }
    docs.positioning.category = { value: 'People ops', source: 'user' }
    expect(workspaceLooksLogistics(docs)).toBe(false)
  })

  it('is true when industry or ICP mentions logistics', () => {
    const docs = emptyProjectDocs('https://example.com')
    docs.company.industry = { value: 'Fleet logistics software', source: 'user' }
    // One strong signal is not enough by itself.
    expect(workspaceLooksLogistics(docs)).toBe(false)
    docs.icp.painTriggers = ['Manual rider assignment']
    expect(workspaceLooksLogistics(docs)).toBe(true)
  })

  it('is true when targeting pains mention riders', () => {
    const docs = emptyProjectDocs('https://example.com')
    const targeting = {
      painTriggers: { selected: ['Finding reliable riders'], custom: [] },
    } as unknown as TargetingScope
    expect(workspaceLooksLogistics(docs, targeting)).toBe(false)
    docs.positioning.whoItsFor = { value: 'Courier operators', source: 'user' }
    docs.product.howItWorks = { value: 'Dispatch board for riders', source: 'user' }
    expect(workspaceLooksLogistics(docs, targeting)).toBe(true)
  })

  it('does not flip on a single weak “delivery” in a one-liner', () => {
    const docs = emptyProjectDocs('https://example.com')
    docs.company.industry = { value: 'HR software', source: 'user' }
    docs.positioning.oneLiner = {
      value: 'We help teams improve delivery of feedback cycles',
      source: 'user',
    }
    expect(workspaceLooksLogistics(docs)).toBe(false)
  })

  it('is true when three weak logistics hints are present', () => {
    const docs = emptyProjectDocs('https://example.com')
    docs.company.industry = { value: 'Commerce workflow software', source: 'user' }
    docs.positioning.whoItsFor = { value: 'Courier dispatch teams', source: 'user' }
    docs.positioning.oneLiner = {
      value: 'Improve delivery coordination for teams',
      source: 'user',
    }
    docs.product.howItWorks = {
      value: 'Shared dispatch board and transport visibility',
      source: 'user',
    }
    expect(workspaceLooksLogistics(docs)).toBe(true)
  })

  it('stays false for generic operations wording without logistics anchors', () => {
    const docs = emptyProjectDocs('https://example.com')
    docs.positioning.whoItsFor = { value: 'Operations teams', source: 'user' }
    docs.positioning.oneLiner = {
      value: 'Improve delivery quality and dispatch visibility across teams',
      source: 'user',
    }
    docs.product.howItWorks = {
      value: 'Transport planning and delivery reporting workflow',
      source: 'user',
    }
    expect(workspaceLooksLogistics(docs)).toBe(false)
  })
})

describe('vertical addenda copy', () => {
  it('keeps logistics addenda courier-aware and generic addenda niche-neutral', () => {
    expect(logisticsListenerAddenda()).toMatch(/fleet vs shipper/i)
    expect(genericFillMindAddenda()).not.toMatch(/any rider/i)
    expect(genericFillMindAddenda()).toMatch(/THIS listener’s purpose/i)
  })
})

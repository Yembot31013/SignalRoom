import { describe, expect, it } from 'vitest'
import { docsSearchIndex, projectBrief } from '@/lib/docs/brief'
import { emptyProjectDocs, filled } from '@/lib/docs/empty'
import { docsInsights } from '@/lib/onboarding/extract'

describe('project brief', () => {
  it('includes playbook and solution so a new hire can operate', () => {
    const docs = {
      ...emptyProjectDocs('https://acme.test'),
      company: {
        ...emptyProjectDocs('https://acme.test').company,
        name: filled('Acme Fleet', 'crawl'),
      },
      positioning: {
        ...emptyProjectDocs('https://acme.test').positioning,
        solution: filled('Assign riders from one board.', 'ai'),
      },
    }
    const brief = projectBrief(docs)
    expect(brief).toContain('Brand: Acme Fleet')
    expect(brief).toContain('Solution: Assign riders from one board.')
    expect(brief).toContain('First DM:')
    expect(docsSearchIndex(docs).some((item) => item.title === 'First DM')).toBe(true)
    expect(docsInsights(docs).some((item) => item.label === 'Brand')).toBe(true)
  })
})

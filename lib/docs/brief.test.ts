import { describe, expect, it } from 'vitest'
import { docsSearchIndex, projectBrief, projectBriefCompact } from '@/lib/docs/brief'
import { emptyProjectDocs, filled } from '@/lib/docs/empty'
import { docsInsights } from '@/lib/onboarding/extract'

describe('project brief', () => {
  it('includes playbook and solution so a new hire can operate', () => {
    const base = emptyProjectDocs('https://acme.test')
    const docs = {
      ...base,
      company: {
        ...base.company,
        name: filled('Acme Fleet', 'crawl'),
      },
      positioning: {
        ...base.positioning,
        solution: filled('Assign riders from one board.', 'ai'),
      },
      playbook: {
        ...base.playbook,
        firstDmApproach: filled(
          'Mention missed drop-offs, ask how they assign riders, then offer a booking link after fit.',
          'ai',
        ),
      },
      voice: {
        ...base.voice,
        doSay: ['Happy to walk through branch dispatch on a short call.'],
        dontSay: ['We replace your entire courier fleet overnight'],
      },
    }
    const brief = projectBrief(docs)
    expect(brief).toContain('Brand: Acme Fleet')
    expect(brief).toContain('Solution: Assign riders from one board.')
    expect(brief).toContain('First DM:')
    expect(brief).toContain('Never say: We replace your entire courier fleet overnight')
    expect(docsSearchIndex(docs).some((item) => item.title === 'First DM')).toBe(true)
    expect(docsInsights(docs).some((item) => item.label === 'Brand')).toBe(true)
  })

  it('does not seed generic Never say / Book a demo bans', () => {
    const docs = emptyProjectDocs('https://acme.test')
    expect(docs.voice.dontSay).toEqual([])
    expect(docs.playbook.neverDo).toEqual([])
    expect(docs.voice.tone.value).toBe('')
    expect(docs.playbook.firstDmApproach.value).toBe('')
  })

  it('surfaces uploaded outreach videos in the full brief', () => {
    const base = emptyProjectDocs('https://acme.test')
    const docs = {
      ...base,
      company: { ...base.company, name: filled('Acme Fleet', 'crawl') },
      media: {
        ...base.media,
        videos: {
          ...base.media.videos,
          pitch: {
            ...base.media.videos.pitch,
            url: 'https://blob.example/pitch.mp4',
            description: 'Cold pitch on missed drop-offs.',
            whenToUse: 'When they ask what you do.',
          },
        },
      },
    }
    const brief = projectBrief(docs)
    expect(brief).toContain('Outreach videos')
    expect(brief).toContain('Pitch video')
    expect(brief).toContain('https://blob.example/pitch.mp4')
    expect(docsSearchIndex(docs).some((item) => item.title === 'Video: Pitch video')).toBe(true)
    expect(projectBriefCompact(docs)).toContain('Cold pitch on missed drop-offs.')
  })
})

import { describe, expect, it } from 'vitest'
import { emptyProjectDocs, filled } from '@/lib/docs/empty'
import {
  emptyProjectMedia,
  followUpVideoSoftAsset,
  listReadyProjectVideos,
  projectVideosBriefLines,
} from '@/lib/docs/project-videos'
import { projectDocsSchema } from '@/lib/schemas'

describe('project docs videos', () => {
  it('defaults media on empty docs and older payloads without media', () => {
    const docs = emptyProjectDocs('https://acme.test')
    expect(docs.media.videos.pitch.whenToUse.length).toBeGreaterThan(10)
    expect(docs.media.customVideos).toEqual([])

    const withoutMedia = { ...docs }
    delete (withoutMedia as { media?: unknown }).media
    const parsed = projectDocsSchema.parse(withoutMedia)
    expect(parsed.media.videos.pitch).toBeTruthy()
    expect(parsed.media.customVideos).toEqual([])
  })

  it('lists only uploaded videos and builds brief lines for the agent', () => {
    const base = emptyProjectDocs('https://acme.test')
    const docs = {
      ...base,
      company: { ...base.company, name: filled('Acme', 'user') },
      media: {
        ...emptyProjectMedia(),
        videos: {
          ...emptyProjectMedia().videos,
          pitch: {
            url: 'https://blob.example/pitch.mp4',
            fileName: 'pitch.mp4',
            description: '90s cold pitch covering dispatch pain.',
            whenToUse: 'After they ask what you do.',
          },
        },
        customVideos: [
          {
            id: 'vid_1',
            title: 'Branch setup',
            url: 'https://blob.example/branch.mp4',
            description: 'How a branch goes live in a week.',
            whenToUse: 'When they ask about onboarding speed.',
          },
          {
            id: 'vid_2',
            title: 'Missing file',
            description: 'No upload yet',
            whenToUse: 'Never',
          },
        ],
      },
    }

    const ready = listReadyProjectVideos(docs)
    expect(ready.map((row) => row.key)).toEqual(['pitch', 'custom:vid_1'])
    const lines = projectVideosBriefLines(docs)
    expect(lines[0]).toMatch(/Outreach videos/i)
    expect(lines.some((line) => line.includes('Pitch video'))).toBe(true)
    expect(lines.some((line) => line.includes('Branch setup'))).toBe(true)
    expect(lines.some((line) => line.includes('Missing file'))).toBe(false)
    expect(lines[0]).toMatch(/quiet follow-ups/i)
    expect(followUpVideoSoftAsset(docs)).toBe('a short ~2 min pitch video')
  })

  it('keeps the full video description on the normal agent brief', () => {
    const base = emptyProjectDocs('https://acme.test')
    const voiceover = 'Night calls versus a tracking link. '.repeat(20).trim()
    const docs = {
      ...base,
      media: {
        ...emptyProjectMedia(),
        videos: {
          ...emptyProjectMedia().videos,
          pitch: {
            url: 'https://blob.example/pitch.mp4',
            description: voiceover,
            whenToUse: 'After they reply.',
          },
        },
      },
    }
    const line = projectVideosBriefLines(docs).find((row) => row.includes('Pitch video')) ?? ''
    expect(line).toContain(voiceover)
    expect(line.length).toBeGreaterThan(280)
  })
})

import { describe, expect, it } from 'vitest'
import { emptyProjectDocs } from '@/lib/docs/empty'
import {
  diagnoseOutboundMediaFailure,
  resolveOutboundMediaFromDraft,
  stripMediaMarkerPrefix,
} from '@/lib/inbox/outbound-media'

function docsWithPitch() {
  const docs = emptyProjectDocs('https://example.com')
  return {
    ...docs,
    media: {
      ...docs.media,
      videos: {
        ...docs.media.videos,
        pitch: {
          ...docs.media.videos.pitch,
          url: 'https://blob.example/pitch.mp4',
          fileName: 'kilo-goosebumps.mp4',
          description: 'Cold pitch',
          whenToUse: 'After soft interest',
        },
      },
    },
  }
}

describe('resolveOutboundMediaFromDraft', () => {
  it('rejects bare [Video] without a caption', () => {
    const docs = docsWithPitch()
    expect(resolveOutboundMediaFromDraft('[Video]', docs)).toBeNull()
    expect(diagnoseOutboundMediaFailure('[Video]', docs)).toBe('missing_caption')
  })

  it('diagnoses missing asset when caption is present but no video uploaded', () => {
    const docs = emptyProjectDocs('https://example.com')
    expect(diagnoseOutboundMediaFailure('[Video] Short look.', docs)).toBe('missing_asset')
  })

  it('attaches pitch video for [Video] marker and keeps an explicit caption', () => {
    const docs = docsWithPitch()
    const resolved = resolveOutboundMediaFromDraft(
      '[Video] Got you — short look at how Kilo cuts the chaos.',
      docs,
    )
    expect(resolved).toMatchObject({
      mediaKind: 'video',
      mediaUrl: 'https://blob.example/pitch.mp4',
      mediaFileName: 'kilo-goosebumps.mp4',
      caption: 'Got you — short look at how Kilo cuts the chaos.',
    })
  })

  it('resolves a named slot key', () => {
    const docs = docsWithPitch()
    const resolved = resolveOutboundMediaFromDraft(
      '[Video:pitch] Here is the clip.',
      docs,
    )
    expect(resolved?.mediaUrl).toBe('https://blob.example/pitch.mp4')
    expect(resolved?.caption).toBe('Here is the clip.')
  })

  it('attaches when the draft embeds a ready video URL', () => {
    const docs = docsWithPitch()
    const resolved = resolveOutboundMediaFromDraft(
      'Quick look: https://blob.example/pitch.mp4 — say the word if you want more.',
      docs,
    )
    expect(resolved?.mediaUrl).toBe('https://blob.example/pitch.mp4')
    expect(resolved?.caption).toBe('Quick look: — say the word if you want more.')
    expect(resolved?.caption).not.toContain('blob.example')
  })

  it('returns null for plain text offers without a marker or URL', () => {
    const docs = docsWithPitch()
    expect(
      resolveOutboundMediaFromDraft(
        'I can send a short ~2 min pitch video if useful.',
        docs,
      ),
    ).toBeNull()
  })

  it('returns null when [Video] is used but no asset is uploaded', () => {
    const docs = emptyProjectDocs('https://example.com')
    expect(resolveOutboundMediaFromDraft('[Video] Quick look.', docs)).toBeNull()
  })
})

describe('stripMediaMarkerPrefix', () => {
  it('removes legacy prefixes', () => {
    expect(stripMediaMarkerPrefix('[Video] Hello')).toBe('Hello')
    expect(stripMediaMarkerPrefix('[video:pitch] Hi')).toBe('Hi')
  })
})

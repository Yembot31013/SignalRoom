import { listReadyProjectVideos } from '@/lib/docs/project-videos'
import type { ProjectDocs, ThreadMessage } from '@/lib/schemas'

export type OutboundMediaAttachment = {
  mediaKind: NonNullable<ThreadMessage['mediaKind']>
  mediaUrl: string
  mediaFileName?: string
  mediaMimeType?: string
  mediaByteSize?: number
  /** Caption / body after stripping markers and embedded asset URLs. */
  caption: string
}

const MEDIA_MARKER =
  /^\[(video|image|audio|document)(?::([^\]]+))?\]\s*/i

/** True when the draft claims to deliver a file (marker present). */
export function draftRequestsMediaDelivery(draft: string): boolean {
  return MEDIA_MARKER.test(draft.trim())
}

export type OutboundMediaResolveFailure =
  | 'missing_caption'
  | 'missing_asset'
  | 'unsupported_kind'

/** Why `[Video]…` failed to resolve — used for operator-facing schedule errors. */
export function diagnoseOutboundMediaFailure(
  draft: string,
  docs: ProjectDocs | null | undefined,
): OutboundMediaResolveFailure | null {
  const raw = draft.trim()
  const marker = raw.match(MEDIA_MARKER)
  if (!marker) return null
  const kind = marker[1]!.toLowerCase()
  if (kind !== 'video') return 'unsupported_kind'
  const caption = raw.slice(marker[0].length).trim()
  if (!caption) return 'missing_caption'
  const ready = docs ? listReadyProjectVideos(docs) : []
  const key = marker[2]?.trim()
  if (!pickReadyVideo(ready, key)) return 'missing_asset'
  return null
}

/**
 * If the draft is meant to deliver a real file (not just talk about one),
 * resolve media + a clean caption so WhatsApp/Telegram and the inbox stay aligned.
 *
 * Supported:
 * - `[Video] caption` → pitch (or first ready) project video + caption (caption required)
 * - `[Video]` alone → null (caption required — WhatsApp and inbox must match)
 * - `[Video:pitch] …` / `[Video:custom:id] …` → named asset + caption
 * - Draft that embeds a ready project video URL → that asset (URL stripped from caption)
 */
export function resolveOutboundMediaFromDraft(
  draft: string,
  docs: ProjectDocs | null | undefined,
): OutboundMediaAttachment | null {
  const raw = draft.trim()
  if (!raw) return null

  const ready = docs ? listReadyProjectVideos(docs) : []
  const marker = raw.match(MEDIA_MARKER)
  if (marker) {
    const kind = marker[1]!.toLowerCase() as OutboundMediaAttachment['mediaKind']
    const key = marker[2]?.trim()
    const caption = raw.slice(marker[0].length).trim()
    if (kind !== 'video') {
      // Non-video markers need an explicit URL elsewhere; without one we cannot attach.
      return null
    }
    if (!caption) return null
    const asset = pickReadyVideo(ready, key)
    if (!asset) return null
    return attachmentFromReady(asset, caption)
  }

  const embedded = ready.find((row) => row.url && raw.includes(row.url))
  if (!embedded) return null
  const caption = raw
    .split(embedded.url)
    .join(' ')
    .replace(/\s+/g, ' ')
    .trim()
  return attachmentFromReady(embedded, caption)
}

/** Strip legacy `[Video]` / kind markers once media is attached (inbox caption). */
export function stripMediaMarkerPrefix(text: string): string {
  return text.trim().replace(MEDIA_MARKER, '').trim()
}

function pickReadyVideo(
  ready: ReturnType<typeof listReadyProjectVideos>,
  key: string | undefined,
): ReturnType<typeof listReadyProjectVideos>[number] | undefined {
  if (ready.length === 0) return undefined
  if (key) {
    const exact = ready.find((row) => row.key === key || row.key === `custom:${key}`)
    if (exact) return exact
  }
  return ready.find((row) => row.key === 'pitch') ?? ready[0]
}

function attachmentFromReady(
  asset: ReturnType<typeof listReadyProjectVideos>[number],
  caption: string,
): OutboundMediaAttachment {
  return {
    mediaKind: 'video',
    mediaUrl: asset.url,
    ...(asset.fileName ? { mediaFileName: asset.fileName } : {}),
    mediaMimeType: 'video/mp4',
    caption,
  }
}

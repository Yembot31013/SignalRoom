import type { CustomProjectVideo, ProjectDocs, ProjectVideoAsset, ProjectVideoSlotKey } from '@/lib/schemas'

/** Max pitch / explainer size (client blob upload + server fallback). */
export const MAX_PROJECT_VIDEO_BYTES = 100 * 1024 * 1024

export const PROJECT_VIDEO_CONTENT_TYPES = [
  'video/mp4',
  'video/webm',
  'video/quicktime',
  'video/x-m4v',
] as const

/** Browser + Node safe — do not import node:crypto here (used from client upload). */
function randomVideoBlobId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID().replace(/-/g, '').slice(0, 20)
  }
  return `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 12)}`
}

export function projectVideoBlobPathname(workspaceId: string, fileName: string): string {
  const safe = fileName.replace(/[^a-zA-Z0-9._-]+/g, '_').slice(0, 80) || 'video.mp4'
  return `signalroom/${workspaceId}/video/${randomVideoBlobId()}-${safe}`
}

export function isAllowedProjectVideo(fileName: string, contentType: string): boolean {
  if (PROJECT_VIDEO_CONTENT_TYPES.includes(contentType as (typeof PROJECT_VIDEO_CONTENT_TYPES)[number])) {
    return true
  }
  if (contentType.startsWith('video/')) return true
  return /\.(mp4|webm|mov|m4v)$/i.test(fileName)
}

/** Fixed slots every workspace can fill — same shape for any product, not Kilo-only. */
export const PROJECT_VIDEO_SLOT_KEYS = [
  'pitch',
  'productExplainer',
  'howItWorks',
  'socialProof',
  'objectionHandler',
] as const satisfies readonly ProjectVideoSlotKey[]

export const PROJECT_VIDEO_SLOT_META: Record<
  ProjectVideoSlotKey,
  { label: string; hint: string; defaultWhenToUse: string }
> = {
  pitch: {
    label: 'Pitch video',
    hint: 'Short cold / intro pitch (about 1–3 min).',
    defaultWhenToUse:
      'Quiet follow-ups (soft nudge so they have a reason not to ignore), when they ask what you do, want a quick look, or after a soft yes — not as the very first cold DM unless they asked for a walkthrough.',
  },
  productExplainer: {
    label: 'Product explainer',
    hint: 'Deeper feature walkthrough for interested leads.',
    defaultWhenToUse:
      'When they want more detail after the pitch, ask how it works, or request a demo-style walkthrough. Fine on a second quiet follow-up if the pitch clip already ran.',
  },
  howItWorks: {
    label: 'How it works',
    hint: 'Step-by-step ops / setup flow.',
    defaultWhenToUse:
      'When they ask about onboarding, day-to-day use, or “how would this fit our team?”',
  },
  socialProof: {
    label: 'Social proof',
    hint: 'Customer story, case study, or proof clip.',
    defaultWhenToUse:
      'When they ask who else uses it, want proof, or hesitate on trust / results. Also strong on a quiet follow-up when the pitch alone did not land.',
  },
  objectionHandler: {
    label: 'Objection / FAQ video',
    hint: 'Addresses price, switching cost, or a common doubt.',
    defaultWhenToUse:
      'When they raise a specific objection covered in the description (price, switching, “we already have X”).',
  },
}

export function emptyProjectVideoAsset(
  defaults?: Partial<Pick<ProjectVideoAsset, 'description' | 'whenToUse'>>,
): ProjectVideoAsset {
  return {
    description: defaults?.description ?? '',
    whenToUse: defaults?.whenToUse ?? '',
  }
}

export function emptyProjectMedia(): ProjectDocs['media'] {
  return {
    videos: {
      pitch: emptyProjectVideoAsset({
        whenToUse: PROJECT_VIDEO_SLOT_META.pitch.defaultWhenToUse,
      }),
      productExplainer: emptyProjectVideoAsset({
        whenToUse: PROJECT_VIDEO_SLOT_META.productExplainer.defaultWhenToUse,
      }),
      howItWorks: emptyProjectVideoAsset({
        whenToUse: PROJECT_VIDEO_SLOT_META.howItWorks.defaultWhenToUse,
      }),
      socialProof: emptyProjectVideoAsset({
        whenToUse: PROJECT_VIDEO_SLOT_META.socialProof.defaultWhenToUse,
      }),
      objectionHandler: emptyProjectVideoAsset({
        whenToUse: PROJECT_VIDEO_SLOT_META.objectionHandler.defaultWhenToUse,
      }),
    },
    customVideos: [],
  }
}

export function videoAssetReady(asset: ProjectVideoAsset | undefined | null): boolean {
  return Boolean(asset?.url?.trim())
}

export function listReadyProjectVideos(docs: ProjectDocs): Array<{
  key: string
  title: string
  url: string
  description: string
  whenToUse: string
  fileName?: string
}> {
  const media = docs.media ?? emptyProjectMedia()
  const fixed = PROJECT_VIDEO_SLOT_KEYS.flatMap((key) => {
    const asset = media.videos[key]
    if (!videoAssetReady(asset)) return []
    return [
      {
        key,
        title: PROJECT_VIDEO_SLOT_META[key].label,
        url: asset.url!.trim(),
        description: asset.description.trim(),
        whenToUse: (asset.whenToUse || PROJECT_VIDEO_SLOT_META[key].defaultWhenToUse).trim(),
        ...(asset.fileName ? { fileName: asset.fileName } : {}),
      },
    ]
  })
  const custom = (media.customVideos ?? []).flatMap((row: CustomProjectVideo) => {
    if (!videoAssetReady(row)) return []
    return [
      {
        key: `custom:${row.id}`,
        title: row.title.trim() || 'Custom video',
        url: row.url!.trim(),
        description: row.description.trim(),
        whenToUse: row.whenToUse.trim(),
        ...(row.fileName ? { fileName: row.fileName } : {}),
      },
    ]
  })
  return [...fixed, ...custom]
}

/**
 * Soft-asset phrase for quiet follow-up drafts — pitch first, then social proof,
 * then any other ready clip. Keeps the bump human; does not paste the raw URL.
 */
export function followUpVideoSoftAsset(docs: ProjectDocs | null | undefined): string | undefined {
  if (!docs) return undefined
  const ready = listReadyProjectVideos(docs)
  if (ready.length === 0) return undefined
  const pick =
    ready.find((row) => row.key === 'pitch') ??
    ready.find((row) => row.key === 'socialProof') ??
    ready[0]
  if (!pick) return undefined
  if (pick.key === 'pitch') return 'a short ~2 min pitch video'
  if (pick.key === 'socialProof') return 'a short social-proof clip'
  return `a short ${pick.title.toLowerCase()} video`
}

/** Operator + agent brief lines — what the video is and when to send it. */
export function projectVideosBriefLines(docs: ProjectDocs): string[] {
  const ready = listReadyProjectVideos(docs)
  if (ready.length === 0) return []
  return [
    'Outreach videos (quiet follow-ups + when whenToUse matches — never spam the first cold DM):',
    ...ready.map((row) => {
      const desc = row.description ? ` — ${row.description.slice(0, 280)}` : ''
      const when = row.whenToUse ? ` When: ${row.whenToUse.slice(0, 220)}` : ''
      return `• ${row.title}${desc}.${when} URL: ${row.url}`
    }),
  ]
}

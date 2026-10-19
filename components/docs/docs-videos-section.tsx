'use client'

import { useRef, useState } from 'react'
import { Film, Loader2, Plus, Trash2, Upload } from 'lucide-react'
import { uploadProjectVideoFile } from '@/lib/docs/upload-project-video'
import {
  emptyProjectMedia,
  emptyProjectVideoAsset,
  PROJECT_VIDEO_SLOT_KEYS,
  PROJECT_VIDEO_SLOT_META,
  videoAssetReady,
} from '@/lib/docs/project-videos'
import type { CustomProjectVideo, ProjectDocs, ProjectVideoAsset, ProjectVideoSlotKey } from '@/lib/schemas'

type Props = {
  workspaceId: string
  docs: ProjectDocs
  onChange: (docs: ProjectDocs) => void
}

export function DocsVideosSection({ workspaceId, docs, onChange }: Props) {
  const media = docs.media ?? emptyProjectMedia()
  const [uploadingKey, setUploadingKey] = useState<string | null>(null)
  const [uploadError, setUploadError] = useState<string | null>(null)

  function patchMedia(next: ProjectDocs['media']) {
    onChange({ ...docs, media: next })
  }

  function patchFixed(slot: ProjectVideoSlotKey, patch: Partial<ProjectVideoAsset>) {
    const current = media.videos[slot] ?? emptyProjectVideoAsset()
    patchMedia({
      ...media,
      videos: {
        ...media.videos,
        [slot]: { ...current, ...patch },
      },
    })
  }

  function clearFixed(slot: ProjectVideoSlotKey) {
    const current = media.videos[slot] ?? emptyProjectVideoAsset()
    patchFixed(slot, {
      url: undefined,
      fileName: undefined,
      mimeType: undefined,
      byteSize: undefined,
      durationSec: undefined,
      uploadedAt: undefined,
      description: current.description,
      whenToUse: current.whenToUse || PROJECT_VIDEO_SLOT_META[slot].defaultWhenToUse,
    })
  }

  function patchCustom(id: string, patch: Partial<CustomProjectVideo>) {
    patchMedia({
      ...media,
      customVideos: media.customVideos.map((row) =>
        row.id === id ? { ...row, ...patch } : row,
      ),
    })
  }

  function removeCustom(id: string) {
    patchMedia({
      ...media,
      customVideos: media.customVideos.filter((row) => row.id !== id),
    })
  }

  function addCustom() {
    const row: CustomProjectVideo = {
      id: crypto.randomUUID(),
      title: '',
      description: '',
      whenToUse: 'When the lead asks about this specific topic — fill description so the agent knows the clip.',
    }
    patchMedia({
      ...media,
      customVideos: [...media.customVideos, row],
    })
  }

  async function handleUpload(key: string, file: File | undefined, apply: (uploaded: Awaited<ReturnType<typeof uploadProjectVideoFile>>) => void) {
    if (!file) return
    setUploadError(null)
    setUploadingKey(key)
    try {
      const uploaded = await uploadProjectVideoFile(workspaceId, file)
      apply(uploaded)
    } catch (caught) {
      setUploadError(caught instanceof Error ? caught.message : 'Could not upload video.')
    } finally {
      setUploadingKey(null)
    }
  }

  return (
    <div className="rounded-xl border border-[#f5dda6] bg-[#fffbf2] p-4 dark:border-[#423419] dark:bg-[#1b1710]">
      <div className="flex items-start justify-between gap-3">
        <div>
          <label className="flex items-center gap-2 text-xs font-black">
            <Film size={14} /> Outreach videos
          </label>
          <p className="mt-1 text-[11px] leading-relaxed text-[var(--muted)]">
            Upload clips for quiet follow-ups and interested replies — same idea as the booking
            link. Fill description + when to use so the agent knows what each video covers.
          </p>
        </div>
      </div>

      {uploadError ? <p className="mt-3 text-xs text-red-600">{uploadError}</p> : null}

      <div className="mt-4 space-y-4">
        {PROJECT_VIDEO_SLOT_KEYS.map((slot) => {
          const meta = PROJECT_VIDEO_SLOT_META[slot]
          const asset = media.videos[slot] ?? emptyProjectVideoAsset({
            whenToUse: meta.defaultWhenToUse,
          })
          const busy = uploadingKey === slot
          return (
            <VideoCard
              key={slot}
              title={meta.label}
              hint={meta.hint}
              asset={asset}
              busy={busy}
              onDescription={(description) => patchFixed(slot, { description })}
              onWhenToUse={(whenToUse) => patchFixed(slot, { whenToUse })}
              onClear={() => clearFixed(slot)}
              onFile={(file) =>
                void handleUpload(slot, file, (uploaded) =>
                  patchFixed(slot, {
                    url: uploaded.url,
                    fileName: uploaded.fileName,
                    mimeType: uploaded.mimeType,
                    byteSize: uploaded.byteSize,
                    uploadedAt: uploaded.uploadedAt,
                    whenToUse: asset.whenToUse || meta.defaultWhenToUse,
                  }),
                )
              }
            />
          )
        })}
      </div>

      <div className="mt-5 border-t border-[#ecd291]/80 pt-4 dark:border-[#423419]">
        <div className="flex items-center justify-between gap-2">
          <div>
            <p className="text-xs font-black">Custom videos</p>
            <p className="mt-0.5 text-[11px] text-[var(--muted)]">
              Your own clips — title, upload, description, and when the agent should use them.
            </p>
          </div>
          <button
            type="button"
            onClick={addCustom}
            className="inline-flex items-center gap-1 rounded-lg border border-[#ecd291] bg-white px-2.5 py-1.5 text-[11px] font-bold dark:bg-[#141416]"
          >
            <Plus size={12} /> Add custom
          </button>
        </div>

        <div className="mt-3 space-y-4">
          {media.customVideos.length === 0 ? (
            <p className="text-[11px] text-[var(--muted)]">No custom videos yet.</p>
          ) : (
            media.customVideos.map((row) => {
              const busy = uploadingKey === `custom:${row.id}`
              return (
                <div
                  key={row.id}
                  className="rounded-lg border border-[#ecd291]/90 bg-white/80 p-3 dark:border-[#423419] dark:bg-[#141416]/80"
                >
                  <div className="flex items-start justify-between gap-2">
                    <input
                      value={row.title}
                      onChange={(event) => patchCustom(row.id, { title: event.target.value })}
                      placeholder="Title (e.g. Branch onboarding walkthrough)"
                      className="flex-1 rounded-lg border border-[#ecd291] bg-white px-3 py-2 text-xs font-bold outline-none dark:bg-[#141416]"
                    />
                    <button
                      type="button"
                      onClick={() => removeCustom(row.id)}
                      className="inline-flex items-center gap-1 rounded-lg border px-2 py-1.5 text-[11px] text-red-700"
                      aria-label="Remove custom video"
                    >
                      <Trash2 size={12} />
                    </button>
                  </div>
                  <VideoFields
                    asset={row}
                    busy={busy}
                    onDescription={(description) => patchCustom(row.id, { description })}
                    onWhenToUse={(whenToUse) => patchCustom(row.id, { whenToUse })}
                    onClear={() =>
                      patchCustom(row.id, {
                        url: undefined,
                        fileName: undefined,
                        mimeType: undefined,
                        byteSize: undefined,
                        durationSec: undefined,
                        uploadedAt: undefined,
                      })
                    }
                    onFile={(file) =>
                      void handleUpload(`custom:${row.id}`, file, (uploaded) =>
                        patchCustom(row.id, {
                          url: uploaded.url,
                          fileName: uploaded.fileName,
                          mimeType: uploaded.mimeType,
                          byteSize: uploaded.byteSize,
                          uploadedAt: uploaded.uploadedAt,
                        }),
                      )
                    }
                  />
                </div>
              )
            })
          )}
        </div>
      </div>
    </div>
  )
}

function VideoCard({
  title,
  hint,
  asset,
  busy,
  onDescription,
  onWhenToUse,
  onClear,
  onFile,
}: {
  title: string
  hint: string
  asset: ProjectVideoAsset
  busy: boolean
  onDescription: (value: string) => void
  onWhenToUse: (value: string) => void
  onClear: () => void
  onFile: (file: File | undefined) => void
}) {
  return (
    <div className="rounded-lg border border-[#ecd291]/90 bg-white/80 p-3 dark:border-[#423419] dark:bg-[#141416]/80">
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="text-xs font-black">{title}</p>
          <p className="mt-0.5 text-[11px] text-[var(--muted)]">{hint}</p>
        </div>
      </div>
      <VideoFields
        asset={asset}
        busy={busy}
        onDescription={onDescription}
        onWhenToUse={onWhenToUse}
        onClear={onClear}
        onFile={onFile}
      />
    </div>
  )
}

function VideoFields({
  asset,
  busy,
  onDescription,
  onWhenToUse,
  onClear,
  onFile,
}: {
  asset: ProjectVideoAsset
  busy: boolean
  onDescription: (value: string) => void
  onWhenToUse: (value: string) => void
  onClear: () => void
  onFile: (file: File | undefined) => void
}) {
  const inputRef = useRef<HTMLInputElement>(null)
  const ready = videoAssetReady(asset)

  return (
    <div className="mt-3 space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <input
          ref={inputRef}
          type="file"
          accept="video/mp4,video/webm,video/quicktime,video/x-m4v,.mp4,.webm,.mov,.m4v"
          className="hidden"
          onChange={(event) => {
            const file = event.target.files?.[0]
            onFile(file)
            event.target.value = ''
          }}
        />
        <button
          type="button"
          disabled={busy}
          onClick={() => inputRef.current?.click()}
          className="inline-flex items-center gap-1.5 rounded-lg border border-[#ecd291] bg-white px-3 py-1.5 text-[11px] font-bold disabled:opacity-60 dark:bg-[#141416]"
        >
          {busy ? <Loader2 size={12} className="animate-spin" /> : <Upload size={12} />}
          {busy ? 'Uploading…' : ready ? 'Replace video' : 'Upload video'}
        </button>
        {ready ? (
          <>
            <a
              href={asset.url}
              target="_blank"
              rel="noreferrer"
              className="truncate text-[11px] font-mono text-[var(--muted)] underline"
            >
              {asset.fileName || 'Open video'}
            </a>
            <button
              type="button"
              onClick={onClear}
              className="inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] text-red-700"
            >
              <Trash2 size={11} /> Clear file
            </button>
          </>
        ) : (
          <span className="text-[11px] text-[var(--muted)]">No file yet</span>
        )}
      </div>
      <label className="block text-[10px] font-bold uppercase tracking-wide text-[var(--muted)]">
        Description
        <textarea
          value={asset.description}
          onChange={(event) => onDescription(event.target.value)}
          rows={3}
          placeholder="What happens in the video — facts the agent can rely on."
          className="mt-1 w-full rounded-lg border border-[#ecd291] bg-white px-3 py-2 text-xs outline-none dark:bg-[#141416]"
        />
      </label>
      <label className="block text-[10px] font-bold uppercase tracking-wide text-[var(--muted)]">
        When to use
        <textarea
          value={asset.whenToUse}
          onChange={(event) => onWhenToUse(event.target.value)}
          rows={2}
          placeholder="When should the agent send or offer this clip?"
          className="mt-1 w-full rounded-lg border border-[#ecd291] bg-white px-3 py-2 text-xs outline-none dark:bg-[#141416]"
        />
      </label>
    </div>
  )
}

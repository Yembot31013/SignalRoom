import { upload } from '@vercel/blob/client'
import {
  isAllowedProjectVideo,
  MAX_PROJECT_VIDEO_BYTES,
  projectVideoBlobPathname,
} from '@/lib/docs/project-videos'

export type UploadedProjectVideo = {
  url: string
  fileName: string
  mimeType: string
  byteSize: number
  uploadedAt: string
}

type UploadOk = {
  success: true
  data: {
    url: string
    fileName: string
    mimeType: string
    byteSize: number
    uploadedAt: string
  }
}

/**
 * Upload a project docs video: prefer client → Blob (large files), fall back to FormData API (demo).
 */
export async function uploadProjectVideoFile(
  workspaceId: string,
  file: File,
): Promise<UploadedProjectVideo> {
  if (file.size <= 0) {
    throw new Error('Video file is empty.')
  }
  if (file.size > MAX_PROJECT_VIDEO_BYTES) {
    throw new Error('Video must be under 100MB.')
  }
  const mimeType = file.type || 'video/mp4'
  const fileName = file.name || 'video.mp4'
  if (!isAllowedProjectVideo(fileName, mimeType)) {
    throw new Error('Upload an MP4, WebM, or MOV video.')
  }

  try {
    const pathname = projectVideoBlobPathname(workspaceId, fileName)
    const blob = await upload(pathname, file, {
      access: 'public',
      handleUploadUrl: '/api/workspace/docs/videos/upload',
      contentType: mimeType,
    })
    return {
      url: blob.url,
      fileName,
      mimeType,
      byteSize: file.size,
      uploadedAt: new Date().toISOString(),
    }
  } catch {
    return uploadProjectVideoViaForm(file)
  }
}

async function uploadProjectVideoViaForm(file: File): Promise<UploadedProjectVideo> {
  const form = new FormData()
  form.append('file', file)
  const response = await fetch('/api/workspace/docs/videos', {
    method: 'POST',
    body: form,
  })
  const payload: unknown = await response.json()
  if (
    typeof payload !== 'object' ||
    payload === null ||
    !('success' in payload) ||
    payload.success !== true ||
    !('data' in payload)
  ) {
    const message =
      payload &&
      typeof payload === 'object' &&
      'error' in payload &&
      typeof payload.error === 'string'
        ? payload.error
        : 'Could not upload video.'
    throw new Error(message)
  }
  const data = (payload as UploadOk).data
  return {
    url: data.url,
    fileName: data.fileName,
    mimeType: data.mimeType,
    byteSize: data.byteSize,
    uploadedAt: data.uploadedAt,
  }
}

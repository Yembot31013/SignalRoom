import { requireUserId } from '@/lib/auth/session'
import { storeBlob } from '@/lib/blob'
import {
  isAllowedProjectVideo,
  MAX_PROJECT_VIDEO_BYTES,
  projectVideoBlobPathname,
} from '@/lib/docs/project-videos'
import { getEnv, isDemoMode } from '@/lib/env'
import { AppError, errorResponse, ok } from '@/lib/errors'
import { nowIso } from '@/lib/schemas'
import { requireCurrentWorkspace } from '@/lib/workspace/current'

/**
 * Server-side video upload fallback (demo / memory blob, or when client upload is unavailable).
 * Large production uploads should use `/api/workspace/docs/videos/upload` + client `upload()`.
 */
export async function POST(request: Request): Promise<Response> {
  try {
    const userId = await requireUserId()
    const workspace = await requireCurrentWorkspace(userId)
    const form = await request.formData()
    const file = form.get('file')
    if (!(file instanceof File)) {
      throw new AppError('validation', 'Attach a video file to upload.')
    }
    if (file.size <= 0) {
      throw new AppError('validation', 'Video file is empty.')
    }
    if (file.size > MAX_PROJECT_VIDEO_BYTES) {
      throw new AppError('validation', 'Video must be under 100MB.')
    }
    const contentType = file.type || 'application/octet-stream'
    const name = file.name || 'video.mp4'
    if (!isAllowedProjectVideo(name, contentType)) {
      throw new AppError('validation', 'Upload an MP4, WebM, or MOV video.')
    }

    const env = getEnv()
    if (!isDemoMode(env) && !env.BLOB_READ_WRITE_TOKEN) {
      throw new AppError('validation', 'Blob storage is not configured.')
    }

    const pathname = projectVideoBlobPathname(workspace.id, name)
    const buffer = await file.arrayBuffer()
    const stored = await storeBlob(pathname, buffer, contentType)

    return ok({
      url: stored.url,
      pathname: stored.pathname,
      fileName: name,
      mimeType: contentType,
      byteSize: file.size,
      uploadedAt: nowIso(),
    })
  } catch (error) {
    return errorResponse(error)
  }
}

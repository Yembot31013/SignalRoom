import { handleUpload, type HandleUploadBody } from '@vercel/blob/client'
import { requireUserId } from '@/lib/auth/session'
import {
  MAX_PROJECT_VIDEO_BYTES,
  PROJECT_VIDEO_CONTENT_TYPES,
} from '@/lib/docs/project-videos'
import { getEnv, isDemoMode } from '@/lib/env'
import { AppError, errorResponse } from '@/lib/errors'
import { requireCurrentWorkspace } from '@/lib/workspace/current'

/**
 * Client-upload token endpoint for project docs videos (avoids serverless body limits).
 * Browser calls `upload()` from `@vercel/blob/client` against this URL.
 */
export async function POST(request: Request): Promise<Response> {
  try {
    const userId = await requireUserId()
    const workspace = await requireCurrentWorkspace(userId)
    const env = getEnv()
    if (isDemoMode(env) || !env.BLOB_READ_WRITE_TOKEN) {
      throw new AppError(
        'validation',
        'Blob storage is not configured. Use the demo upload path or set BLOB_READ_WRITE_TOKEN.',
      )
    }

    const body = (await request.json()) as HandleUploadBody
    const jsonResponse = await handleUpload({
      body,
      request,
      onBeforeGenerateToken: async (pathname) => {
        if (!pathname.startsWith(`signalroom/${workspace.id}/video/`)) {
          throw new AppError('forbidden', 'Invalid video upload path.')
        }
        return {
          allowedContentTypes: [...PROJECT_VIDEO_CONTENT_TYPES],
          maximumSizeInBytes: MAX_PROJECT_VIDEO_BYTES,
          tokenPayload: JSON.stringify({ workspaceId: workspace.id }),
        }
      },
    })
    return Response.json(jsonResponse)
  } catch (error) {
    return errorResponse(error)
  }
}

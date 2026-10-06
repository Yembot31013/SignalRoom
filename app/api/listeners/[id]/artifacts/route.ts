import { requireUserId } from '@/lib/auth/session'
import { blobPath, storeBlob, storeTextBlob } from '@/lib/blob'
import { AppError, errorResponse, ok } from '@/lib/errors'
import { createId } from '@/lib/ids'
import { listArtifacts, requireListener, saveArtifact } from '@/lib/repos'
import { nowIso, type ArtifactKind } from '@/lib/schemas'

type Params = { params: Promise<{ id: string }> }

export async function GET(_request: Request, { params }: Params): Promise<Response> {
  try {
    await requireUserId()
    const { id } = await params
    await requireListener(id)
    return ok({ artifacts: await listArtifacts(id) })
  } catch (error) {
    return errorResponse(error)
  }
}

export async function POST(request: Request, { params }: Params): Promise<Response> {
  try {
    await requireUserId()
    const { id } = await params
    const listener = await requireListener(id)
    const form = await request.formData()
    const file = form.get('file')
    if (!(file instanceof File)) {
      throw new AppError('validation', 'Attach a file to upload.')
    }
    if (file.size > 8 * 1024 * 1024) {
      throw new AppError('validation', 'File must be under 8MB.')
    }
    const name = file.name || 'attachment'
    const contentType = file.type || 'application/octet-stream'
    const kind = detectKind(name, contentType)
    const pathname = `${blobPath(listener.workspaceId, 'upload')}-${sanitize(name)}`
    let blobUrl = ''
    let storedPath = pathname
    let textPreview: string | undefined

    if (kind === 'whatsapp-export' || contentType.startsWith('text/') || name.endsWith('.json')) {
      const text = await file.text()
      textPreview = text.slice(0, 4_000)
      const stored = await storeTextBlob(pathname, text, contentType.startsWith('text/') ? contentType : 'text/plain')
      blobUrl = stored.url
      storedPath = stored.pathname
    } else {
      const buffer = await file.arrayBuffer()
      const stored = await storeBlob(pathname, buffer, contentType)
      blobUrl = stored.url
      storedPath = stored.pathname
    }

    const artifact = await saveArtifact({
      id: createId('art'),
      workspaceId: listener.workspaceId,
      listenerId: listener.id,
      name,
      kind,
      contentType,
      blobUrl,
      pathname: storedPath,
      byteSize: file.size,
      ...(textPreview ? { textPreview } : {}),
      createdAt: nowIso(),
    })
    return ok({ artifact })
  } catch (error) {
    return errorResponse(error)
  }
}

function detectKind(name: string, contentType: string): ArtifactKind {
  const lower = name.toLowerCase()
  if (
    lower.endsWith('.txt') ||
    lower.includes('whatsapp') ||
    lower.includes('chat') ||
    contentType === 'text/plain'
  ) {
    return 'whatsapp-export'
  }
  if (contentType.startsWith('text/') || lower.endsWith('.json') || lower.endsWith('.md')) {
    return 'text'
  }
  return 'file'
}

function sanitize(name: string): string {
  return name.replace(/[^a-zA-Z0-9._-]+/g, '_').slice(0, 80)
}

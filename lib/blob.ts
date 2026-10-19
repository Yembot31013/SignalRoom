import { put } from '@vercel/blob'
import { getEnv, isDemoMode } from '@/lib/env'
import { createId } from '@/lib/ids'

export type StoredBlob = {
  url: string
  pathname: string
}

export async function storeTextBlob(
  pathname: string,
  body: string,
  contentType = 'text/plain',
): Promise<StoredBlob> {
  return storeBlob(pathname, body, contentType)
}

export async function storeBlob(
  pathname: string,
  body: string | Blob | ArrayBuffer,
  contentType: string,
): Promise<StoredBlob> {
  const env = getEnv()
  if (isDemoMode(env) || !env.BLOB_READ_WRITE_TOKEN) {
    return {
      url: `memory://${pathname}`,
      pathname,
    }
  }
  const blob = await put(pathname, body, {
    access: 'public',
    contentType,
    token: env.BLOB_READ_WRITE_TOKEN,
    // Archive/sync retries can rewrite the same logical chunk path after a
    // partial failure — without this, Vercel throws and Telegram backfill pauses.
    allowOverwrite: true,
  })
  return { url: blob.url, pathname: blob.pathname }
}

export function blobPath(
  workspaceId: string,
  kind: 'crawl' | 'upload' | 'export' | 'video',
): string {
  return `signalroom/${workspaceId}/${kind}/${createId('blob')}`
}

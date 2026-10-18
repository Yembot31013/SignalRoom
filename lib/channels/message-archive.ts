import { recordArchiveActivity } from '@/lib/channels/archive-activity'
import { storeTextBlob } from '@/lib/blob'
import { createId } from '@/lib/ids'
import { getKv } from '@/lib/kv'
import { keys } from '@/lib/repos/keys'
import { nowIso } from '@/lib/schemas'
import {
  digitsOnly,
  expandQueryVariants,
  phonesMatch,
  textMatchesQuery,
} from '@/lib/search/query-match'

/** One group message row stored in JSONL archive chunks (blob or memory). */
export type ArchiveMessage = {
  id: string
  telegramMsgId?: number
  senderId: string
  senderName: string
  text: string
  sentAt: string
}

export type ArchiveChunkRef = {
  index: number
  url: string
  pathname: string
  count: number
  /** Set when blob token is missing — body lives in KV under this key. */
  memoryKey?: string
}

export type MessageArchiveIndex = {
  listenerId: string
  workspaceId: string
  channel: 'whatsapp' | 'telegram'
  groupId: string
  messageCount: number
  senderCount: number
  chunkCount: number
  chunks: ArchiveChunkRef[]
  backfill: {
    oldestTelegramId?: number
    newestTelegramId?: number
    done: boolean
    /** budget = strategic cap; end_of_history = Telegram empty; forward_caught_up = live tip; whatsapp-export = chat .txt ingest */
    stopReason?: 'budget' | 'end_of_history' | 'forward_caught_up' | 'whatsapp-export'
    /** Soft cap for older-history walk (default TELEGRAM_ARCHIVE_BUDGET_MESSAGES). */
    budgetMaxMessages?: number
    lastError?: string
  }
  /** Telegram GetFullChannel / dialogs total when known. */
  groupMemberTotal?: number
  updatedAt: string
}

const CHUNK_SIZE = 150
const MAX_SEARCH_CHUNKS = 40

export async function getMessageArchive(
  listenerId: string,
): Promise<MessageArchiveIndex | null> {
  const raw = await getKv().get(keys.listenerMessageArchive(listenerId))
  if (!raw || typeof raw !== 'object') return null
  return raw as MessageArchiveIndex
}

export async function saveMessageArchive(index: MessageArchiveIndex): Promise<MessageArchiveIndex> {
  const next = { ...index, updatedAt: nowIso() }
  await getKv().set(keys.listenerMessageArchive(next.listenerId), next)
  return next
}

export function emptyMessageArchive(input: {
  listenerId: string
  workspaceId: string
  channel: 'whatsapp' | 'telegram'
  groupId: string
}): MessageArchiveIndex {
  return {
    listenerId: input.listenerId,
    workspaceId: input.workspaceId,
    channel: input.channel,
    groupId: input.groupId,
    messageCount: 0,
    senderCount: 0,
    chunkCount: 0,
    chunks: [],
    backfill: { done: false },
    updatedAt: nowIso(),
  }
}

/** Append messages to the archive as JSONL chunks. Dedupes by message id. */
export async function appendArchiveMessages(
  index: MessageArchiveIndex,
  messages: ArchiveMessage[],
  options?: { skipActivity?: boolean },
): Promise<{ index: MessageArchiveIndex; appended: number; skipped: number }> {
  if (messages.length === 0) return { index, appended: 0, skipped: 0 }

  const seen = await loadRecentIdSet(index)
  const fresh: ArchiveMessage[] = []
  let skipped = 0
  for (const message of messages) {
    if (!message.id || !message.text.trim()) {
      skipped += 1
      continue
    }
    if (seen.has(message.id)) {
      skipped += 1
      continue
    }
    seen.add(message.id)
    fresh.push({
      ...message,
      text: message.text.trim().slice(0, 2000),
      senderName: message.senderName.trim().slice(0, 120),
    })
  }
  if (fresh.length === 0) return { index, appended: 0, skipped }

  let next = { ...index, chunks: [...index.chunks] }
  for (let i = 0; i < fresh.length; i += CHUNK_SIZE) {
    const batch = fresh.slice(i, i + CHUNK_SIZE)
    const chunkIndex = next.chunkCount
    // Unique pathname per write so concurrent syncs never collide on chunk-N.jsonl.
    const pathname = `signalroom/${next.workspaceId}/archive/${next.listenerId}/chunk-${chunkIndex}-${createId('chk')}.jsonl`
    const body = batch.map((row) => JSON.stringify(row)).join('\n') + '\n'
    const stored = await storeTextBlob(pathname, body, 'application/x-ndjson')
    const memoryKey =
      stored.url.startsWith('memory://') ? keys.archiveChunkBody(pathname) : undefined
    if (memoryKey) {
      await getKv().set(memoryKey, body)
    }
    next = {
      ...next,
      chunkCount: chunkIndex + 1,
      messageCount: next.messageCount + batch.length,
      chunks: [
        ...next.chunks,
        {
          index: chunkIndex,
          url: stored.url,
          pathname: stored.pathname,
          count: batch.length,
          ...(memoryKey ? { memoryKey } : {}),
        },
      ],
    }
    for (const row of batch) {
      await getKv().sadd(keys.listenerArchiveSenders(next.listenerId), row.senderId)
    }
  }

  const senderCount = (await getKv().smembers(keys.listenerArchiveSenders(next.listenerId))).length
  next = { ...next, senderCount, updatedAt: nowIso() }
  await getKv().set(keys.listenerMessageArchive(next.listenerId), next)
  // Keep a rolling window of recent ids for cheap dedupe (last ~2 chunks).
  await persistRecentIdSet(next.listenerId, seen)
  // Day/week activity — skip when the caller already bumped counters (live webhook path).
  if (!options?.skipActivity) {
    await recordArchiveActivity(next.listenerId, fresh)
  }
  return { index: next, appended: fresh.length, skipped }
}

async function loadRecentIdSet(index: MessageArchiveIndex): Promise<Set<string>> {
  const raw = await getKv().get(keys.listenerArchiveRecentIds(index.listenerId))
  if (Array.isArray(raw)) return new Set(raw.map(String))
  return new Set()
}

async function persistRecentIdSet(listenerId: string, ids: Set<string>): Promise<void> {
  const list = [...ids]
  const trimmed = list.slice(Math.max(0, list.length - CHUNK_SIZE * 3))
  await getKv().set(keys.listenerArchiveRecentIds(listenerId), trimmed, { ex: 60 * 60 * 24 * 14 })
}

export async function readArchiveChunk(chunk: ArchiveChunkRef): Promise<ArchiveMessage[]> {
  let body = ''
  if (chunk.memoryKey) {
    const raw = await getKv().get(chunk.memoryKey)
    body = typeof raw === 'string' ? raw : ''
  } else if (chunk.url.startsWith('memory://')) {
    const raw = await getKv().get(keys.archiveChunkBody(chunk.pathname))
    body = typeof raw === 'string' ? raw : ''
  } else {
    const response = await fetch(chunk.url)
    if (!response.ok) return []
    body = await response.text()
  }
  const rows: ArchiveMessage[] = []
  for (const line of body.split('\n')) {
    if (!line.trim()) continue
    try {
      const parsed = JSON.parse(line) as ArchiveMessage
      if (parsed?.id && parsed.text) rows.push(parsed)
    } catch {
      // skip bad line
    }
  }
  return rows
}

export type ArchiveSearchHit = ArchiveMessage & { chunkIndex: number }

/** Keyword search newest chunks first — bounded, never loads full archive into the model. */
export async function searchMessageArchive(
  index: MessageArchiveIndex,
  query: string,
  options?: { limit?: number; maxChunks?: number },
): Promise<ArchiveSearchHit[]> {
  const variants = expandQueryVariants(query)
  if (variants.length === 0) return []
  const limit = Math.max(1, Math.min(options?.limit ?? 20, 80))
  const maxChunks = Math.max(
    1,
    Math.min(options?.maxChunks ?? MAX_SEARCH_CHUNKS, index.chunks.length || MAX_SEARCH_CHUNKS),
  )
  const hits: ArchiveSearchHit[] = []
  const seen = new Set<string>()
  const chunksNewestFirst = [...index.chunks].reverse().slice(0, maxChunks)
  const phoneNeedle = digitsOnly(query)
  const lookingForPhone = phoneNeedle.length >= 7

  for (const chunk of chunksNewestFirst) {
    const rows = await readArchiveChunk(chunk)
    for (let i = rows.length - 1; i >= 0; i -= 1) {
      const row = rows[i]!
      const hay = `${row.text}\n${row.senderName}\n${row.senderId}`
      const matched =
        variants.some((variant) => textMatchesQuery(hay, variant)) ||
        (lookingForPhone && phonesMatch(row.senderId, phoneNeedle))
      if (!matched) continue
      if (seen.has(row.id)) continue
      seen.add(row.id)
      hits.push({ ...row, chunkIndex: chunk.index })
      if (hits.length >= limit) return hits
    }
  }
  return hits
}

export async function listRecentArchiveMessages(
  index: MessageArchiveIndex,
  limit = 20,
): Promise<ArchiveMessage[]> {
  const out: ArchiveMessage[] = []
  for (const chunk of [...index.chunks].reverse()) {
    const rows = await readArchiveChunk(chunk)
    for (let i = rows.length - 1; i >= 0; i -= 1) {
      out.push(rows[i]!)
      if (out.length >= limit) return out
    }
  }
  return out
}

/** Pull one sender’s messages from newest archive chunks (bounded). */
export async function listArchiveMessagesBySender(
  index: MessageArchiveIndex,
  senderId: string,
  options?: { limit?: number },
): Promise<ArchiveMessage[]> {
  const handle = senderId.trim()
  if (!handle) return []
  const limit = Math.max(1, Math.min(options?.limit ?? 20, 40))
  const out: ArchiveMessage[] = []
  const chunksNewestFirst = [...index.chunks].reverse().slice(0, MAX_SEARCH_CHUNKS)

  for (const chunk of chunksNewestFirst) {
    const rows = await readArchiveChunk(chunk)
    for (let i = rows.length - 1; i >= 0; i -= 1) {
      const row = rows[i]!
      if (row.senderId !== handle && !phonesMatch(row.senderId, handle)) continue
      out.push(row)
      if (out.length >= limit) return out
    }
  }
  return out
}

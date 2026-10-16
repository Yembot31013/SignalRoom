import {
  getMessageArchive,
  listArchiveMessagesBySender,
} from '@/lib/channels/message-archive'
import { saveMember } from '@/lib/repos'
import type { GroupMember, GroupMessageHistoryItem } from '@/lib/schemas'

/** How many of this sender’s archive rows we pull into the lean card for judgment. */
export const MEMBER_ARCHIVE_HYDRATE_LIMIT = 40
/** Keep this many on the roster card after hydrate (bounded Redis payload). */
export const MEMBER_LEAN_HISTORY_KEEP = 24

/**
 * Load this speaker’s messages from the searchable archive by channelUserId
 * (exact senderId, with phone-match fallback). Source of truth = what we ingested —
 * not “every message Telegram ever had” if it never hit the archive.
 */
export async function hydrateMemberFromArchive(
  member: GroupMember,
  options?: { limit?: number; minCached?: number; persist?: boolean },
): Promise<GroupMember> {
  const limit = Math.min(
    Math.max(options?.limit ?? MEMBER_ARCHIVE_HYDRATE_LIMIT, 1),
    MEMBER_ARCHIVE_HYDRATE_LIMIT,
  )
  const minCached = options?.minCached ?? 8
  const persist = options?.persist !== false

  if (member.messages.length >= minCached && member.messages.length >= Math.min(limit, 12)) {
    return member
  }

  const archive = await getMessageArchive(member.listenerId)
  if (!archive) return member

  const rows = await listArchiveMessagesBySender(archive, member.channelUserId, { limit })
  if (rows.length === 0) return member

  const known = new Set(member.messages.map((item) => item.id))
  const fromArchive: GroupMessageHistoryItem[] = rows.map((row) => ({
    id: row.id,
    text: row.text.slice(0, 280),
    time: row.sentAt,
    direction: 'received' as const,
    isLeadSignal: false,
  }))

  // Archive returns newest-first; lean card prefers chronological for LLM history.
  const merged = [...member.messages]
  for (const row of [...fromArchive].reverse()) {
    if (known.has(row.id)) continue
    known.add(row.id)
    merged.push(row)
  }
  merged.sort((a, b) => a.time.localeCompare(b.time))
  const nextMessages = merged.slice(-MEMBER_LEAN_HISTORY_KEEP)
  const newest = nextMessages[nextMessages.length - 1]

  const next: GroupMember = {
    ...member,
    messagesCount: Math.max(member.messagesCount, rows.length, nextMessages.length),
    lastSnippet: newest?.text ?? member.lastSnippet,
    ...(newest?.time ? { lastActiveAt: newest.time } : {}),
    messages: nextMessages,
  }

  if (!persist) return next
  return saveMember(next)
}

/** Strongest quote for UI — prefer LLM pick, else longest recent pain-ish line. */
export function pickEvidenceQuote(
  messages: GroupMessageHistoryItem[],
  preferred?: string | null,
): string {
  const preferredClean = preferred?.trim()
  if (preferredClean) return preferredClean.slice(0, 280)

  const pain = /need|looking|price|cost|help|anyone|dispatch|fleet|rider|deliver|hire|urgent/i
  const scored = [...messages]
    .filter((row) => row.direction === 'received' && row.text.trim().length >= 24)
    .map((row) => {
      const text = row.text.trim()
      let score = Math.min(text.length, 200)
      if (pain.test(text)) score += 80
      return { text, score }
    })
    .sort((a, b) => b.score - a.score)

  return (scored[0]?.text ?? messages[messages.length - 1]?.text ?? '').slice(0, 280)
}

/** Extra supporting lines (not the hero quote) for expandable evidence. */
export function pickEvidenceSnippets(
  messages: GroupMessageHistoryItem[],
  heroQuote: string,
  limit = 4,
): string[] {
  const hero = heroQuote.trim().toLowerCase()
  const out: string[] = []
  const seen = new Set<string>()
  for (const row of [...messages].reverse()) {
    if (row.direction !== 'received') continue
    const text = row.text.trim()
    if (text.length < 20) continue
    const key = text.toLowerCase()
    if (key === hero || seen.has(key)) continue
    if (hero && key.includes(hero.slice(0, 40))) continue
    seen.add(key)
    out.push(text.slice(0, 220))
    if (out.length >= limit) break
  }
  return out
}

import { createHash } from 'node:crypto'
import {
  appendArchiveMessages,
  emptyMessageArchive,
  getMessageArchive,
  saveMessageArchive,
  type ArchiveMessage,
  type MessageArchiveIndex,
} from '@/lib/channels/message-archive'
import { parseChatExportText, type ParsedExportLine } from '@/lib/channels/chat-export'
import type { GroupMember, GroupMessageHistoryItem, Listener } from '@/lib/schemas'

/** Lean roster cards keep a short window; archive holds the full export corpus. */
export const EXPORT_ROSTER_HISTORY_KEEP = 8
/** Append in batches so a large .txt never holds the whole write set in one KV/blob op. */
export const EXPORT_APPEND_BATCH = 300

export type ExportSenderResolution = {
  senderId: string
  senderName: string
  memberId?: string
  isAdmin: boolean
}

/** Stable id so re-uploading the same .txt dedupes instead of doubling the archive. */
export function stableExportMessageId(listenerId: string, line: ParsedExportLine): string {
  const key = [
    listenerId,
    line.time,
    normalizeSenderKey(line.senderRaw),
    line.text.trim().slice(0, 160),
  ].join('|')
  const digest = createHash('sha256').update(key).digest('hex').slice(0, 24)
  return `exp_${digest}`
}

export function normalizeSenderKey(value: string): string {
  const digits = value.replace(/\D/g, '')
  if (digits.length >= 7) return digits
  return value.trim().toLowerCase()
}

export function resolveExportSender(
  senderRaw: string,
  roster: GroupMember[],
): ExportSenderResolution {
  const handleKey = normalizeSenderKey(senderRaw)
  const nameKey = senderRaw.trim().toLowerCase()
  const byHandle = roster.find((row) => normalizeSenderKey(row.channelUserId) === handleKey)
  const byName = roster.find((row) => row.name.trim().toLowerCase() === nameKey)
  const member = byHandle ?? byName ?? null
  if (member) {
    return {
      senderId: member.channelUserId,
      senderName: member.name,
      memberId: member.id,
      isAdmin: member.isAdmin === true,
    }
  }
  return {
    senderId: `export:${normalizeSenderKey(senderRaw)}`,
    senderName: senderRaw.trim().slice(0, 120),
    isAdmin: false,
  }
}

export function linesToArchiveMessages(input: {
  listenerId: string
  lines: ParsedExportLine[]
  roster: GroupMember[]
}): {
  messages: ArchiveMessage[]
  unknownSenders: number
  adminSenders: number
  matchedMemberIds: Set<string>
  rosterBuckets: Map<string, GroupMessageHistoryItem[]>
} {
  const messages: ArchiveMessage[] = []
  const rosterBuckets = new Map<string, GroupMessageHistoryItem[]>()
  const matchedMemberIds = new Set<string>()
  let unknownSenders = 0
  let adminSenders = 0

  for (const line of input.lines) {
    if (!line.text.trim() || !line.senderRaw.trim()) continue
    const resolved = resolveExportSender(line.senderRaw, input.roster)
    if (!resolved.memberId) unknownSenders += 1
    if (resolved.isAdmin) adminSenders += 1

    const id = stableExportMessageId(input.listenerId, line)
    messages.push({
      id,
      senderId: resolved.senderId,
      senderName: resolved.senderName,
      text: line.text.slice(0, 2000),
      sentAt: line.time,
    })

    if (resolved.memberId) {
      matchedMemberIds.add(resolved.memberId)
      const item: GroupMessageHistoryItem = {
        id,
        text: line.text.slice(0, 2000),
        time: line.time,
        direction: 'received',
        isLeadSignal: false,
      }
      const list = rosterBuckets.get(resolved.memberId) ?? []
      list.push(item)
      rosterBuckets.set(resolved.memberId, list)
    }
  }

  return { messages, unknownSenders, adminSenders, matchedMemberIds, rosterBuckets }
}

export function mergeLeanRosterMessages(
  existing: GroupMessageHistoryItem[],
  incoming: GroupMessageHistoryItem[],
  keep = EXPORT_ROSTER_HISTORY_KEEP,
): GroupMessageHistoryItem[] {
  const seen = new Set(existing.map((row) => row.id))
  const merged = [...existing]
  for (const row of incoming) {
    if (seen.has(row.id)) continue
    seen.add(row.id)
    merged.push(row)
  }
  return merged.slice(-keep)
}

export type IngestExportArchiveResult = {
  parsedLines: number
  archiveAppended: number
  archiveSkipped: number
  archiveMessageCount: number
  unknownSendersInArchive: number
  adminLinesInArchive: number
  rosterBuckets: Map<string, GroupMessageHistoryItem[]>
  index: MessageArchiveIndex
}

/**
 * Parse WhatsApp .txt export → durable JSONL archive (full corpus).
 * Unknown senders stay archive-only until search → ensureArchiveMember.
 * Roster stays lean — caller applies buildRosterPatchesFromExport + mergeLeanRosterMessages.
 */
export async function ingestChatExportToArchive(input: {
  listener: Listener
  text: string
  roster: GroupMember[]
}): Promise<IngestExportArchiveResult> {
  const lines = parseChatExportText(input.text)
  const mapped = linesToArchiveMessages({
    listenerId: input.listener.id,
    lines,
    roster: input.roster,
  })

  let index =
    (await getMessageArchive(input.listener.id)) ??
    emptyMessageArchive({
      listenerId: input.listener.id,
      workspaceId: input.listener.workspaceId,
      channel: input.listener.channel === 'telegram' ? 'telegram' : 'whatsapp',
      groupId: input.listener.groupId?.trim() || 'export',
    })

  let archiveAppended = 0
  let archiveSkipped = 0
  for (let i = 0; i < mapped.messages.length; i += EXPORT_APPEND_BATCH) {
    const batch = mapped.messages.slice(i, i + EXPORT_APPEND_BATCH)
    const written = await appendArchiveMessages(index, batch)
    index = written.index
    archiveAppended += written.appended
    archiveSkipped += written.skipped
  }

  // WhatsApp history is export/live — mark complete so the UI does not treat it as TG backfill.
  if (input.listener.channel !== 'telegram' && !index.backfill.done) {
    index = await saveMessageArchive({
      ...index,
      backfill: {
        ...index.backfill,
        done: true,
        stopReason: 'whatsapp-export',
      },
    })
  }

  return {
    parsedLines: lines.length,
    archiveAppended,
    archiveSkipped,
    archiveMessageCount: index.messageCount,
    unknownSendersInArchive: mapped.unknownSenders,
    adminLinesInArchive: mapped.adminSenders,
    rosterBuckets: mapped.rosterBuckets,
    index,
  }
}

/** Apply lean roster history patches after archive ingest (admins skipped when avoidAdmins). */
export function buildRosterPatchesFromExport(input: {
  rosterBuckets: Map<string, GroupMessageHistoryItem[]>
  roster: GroupMember[]
  avoidAdmins: boolean
  keep?: number
}): Array<{ memberId: string; messages: GroupMessageHistoryItem[] }> {
  const keep = input.keep ?? EXPORT_ROSTER_HISTORY_KEEP
  const byId = new Map(input.roster.map((row) => [row.id, row]))
  const patches: Array<{ memberId: string; messages: GroupMessageHistoryItem[] }> = []
  for (const [memberId, messages] of input.rosterBuckets) {
    const member = byId.get(memberId)
    if (!member) continue
    if (input.avoidAdmins && member.isAdmin) continue
    patches.push({
      memberId,
      messages: messages.slice(-keep),
    })
  }
  return patches
}

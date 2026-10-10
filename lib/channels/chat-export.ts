import { isMediaPlaceholderText } from '@/lib/agent/usable-signal-text'
import { createId } from '@/lib/ids'
import type { GroupMember, GroupMessageHistoryItem } from '@/lib/schemas'
import { nowIso } from '@/lib/schemas'

export type ParsedExportLine = {
  senderRaw: string
  text: string
  time: string
}

/** Parse common WhatsApp / Telegram export lines into sender + text. */
export function parseChatExportText(raw: string): ParsedExportLine[] {
  const lines = raw.replace(/\r\n/g, '\n').split('\n')
  const rows: ParsedExportLine[] = []
  // [10/7/25, 2:14:03 PM] Name: message
  const waBracket =
    /^\[(\d{1,2}\/\d{1,2}\/\d{2,4}),?\s+([^\]]+)\]\s+([^:]+):\s*(.*)$/
  // 10/7/25, 2:14 PM - Name: message
  const waDash =
    /^(\d{1,2}\/\d{1,2}\/\d{2,4}),?\s+([^-\n]+)\s+-\s+([^:]+):\s*(.*)$/
  // Telegram-ish: Name, [date time]\nmessage
  let pendingName: string | null = null
  let pendingTime = nowIso()

  for (const line of lines) {
    const trimmed = line.trim()
    if (!trimmed) continue
    let match = trimmed.match(waBracket)
    if (match) {
      rows.push({
        senderRaw: match[3]!.trim(),
        time: toIsoGuess(match[1]!, match[2]!),
        text: match[4]!.trim(),
      })
      pendingName = null
      continue
    }
    match = trimmed.match(waDash)
    if (match) {
      rows.push({
        senderRaw: match[3]!.trim(),
        time: toIsoGuess(match[1]!, match[2]!),
        text: match[4]!.trim(),
      })
      pendingName = null
      continue
    }
    const tgHeader = trimmed.match(/^([^,\[]+),\s*\[([^\]]+)\]\s*$/)
    if (tgHeader) {
      pendingName = tgHeader[1]!.trim()
      pendingTime = toIsoLoose(tgHeader[2]!)
      continue
    }
    if (pendingName) {
      rows.push({ senderRaw: pendingName, time: pendingTime, text: trimmed })
      continue
    }
  }
  return rows.filter(
    (row) =>
      row.text.length > 0 &&
      row.senderRaw.length > 0 &&
      !isMediaPlaceholderText(row.text),
  )
}

export function mapExportLinesToMembers(input: {
  lines: ParsedExportLine[]
  roster: GroupMember[]
  avoidAdmins: boolean
}): {
  matchedMemberIds: string[]
  ignoredUnknown: number
  ignoredAdmins: number
  patches: Array<{ memberId: string; messages: GroupMessageHistoryItem[] }>
} {
  const byHandle = new Map(
    input.roster.map((member) => [normalizeHandle(member.channelUserId), member]),
  )
  const byName = new Map<string, GroupMember>()
  for (const member of input.roster) {
    byName.set(member.name.trim().toLowerCase(), member)
  }

  const bucket = new Map<string, GroupMessageHistoryItem[]>()
  let ignoredUnknown = 0
  let ignoredAdmins = 0

  for (const line of input.lines) {
    const handleKey = normalizeHandle(line.senderRaw)
    const member =
      byHandle.get(handleKey) ?? byName.get(line.senderRaw.trim().toLowerCase()) ?? null
    if (!member) {
      ignoredUnknown += 1
      continue
    }
    if (input.avoidAdmins && member.isAdmin) {
      ignoredAdmins += 1
      continue
    }
    const item: GroupMessageHistoryItem = {
      id: createId('exp'),
      text: line.text.slice(0, 2000),
      time: line.time,
      direction: 'received',
      isLeadSignal: false,
    }
    const list = bucket.get(member.id) ?? []
    list.push(item)
    bucket.set(member.id, list)
  }

  const patches = [...bucket.entries()].map(([memberId, messages]) => ({
    memberId,
    messages,
  }))
  return {
    matchedMemberIds: patches.map((row) => row.memberId),
    ignoredUnknown,
    ignoredAdmins,
    patches,
  }
}

function normalizeHandle(value: string): string {
  return value.replace(/\D/g, '') || value.trim().toLowerCase()
}

function toIsoGuess(datePart: string, timePart: string): string {
  const parsed = Date.parse(`${datePart} ${timePart}`)
  if (!Number.isNaN(parsed)) return new Date(parsed).toISOString()
  return nowIso()
}

function toIsoLoose(value: string): string {
  const parsed = Date.parse(value)
  if (!Number.isNaN(parsed)) return new Date(parsed).toISOString()
  return nowIso()
}

import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { resetEnvCache } from '@/lib/env'
import { resetKvForTests } from '@/lib/kv'
import { searchMessageArchive } from '@/lib/channels/message-archive'
import {
  EXPORT_ROSTER_HISTORY_KEEP,
  buildRosterPatchesFromExport,
  ingestChatExportToArchive,
  linesToArchiveMessages,
  mergeLeanRosterMessages,
  resolveExportSender,
  stableExportMessageId,
} from '@/lib/channels/ingest-export-archive'
import { parseChatExportText } from '@/lib/channels/chat-export'
import type { GroupMember, Listener } from '@/lib/schemas'

function member(
  partial: Partial<GroupMember> & Pick<GroupMember, 'id' | 'channelUserId' | 'name'>,
): GroupMember {
  return {
    workspaceId: 'ws_export',
    listenerId: 'lsn_export',
    company: '',
    messagesCount: 0,
    status: 'passive',
    aiMindCategory: 'passive',
    aiMindThought: '',
    lastSnippet: '',
    reasoning: '',
    messages: [],
    ...partial,
  }
}

function listener(partial?: Partial<Listener>): Listener {
  return {
    id: 'lsn_export',
    workspaceId: 'ws_export',
    slug: 'wa-test',
    name: 'WA Test',
    channel: 'whatsapp',
    connectionId: 'conn_1',
    groupId: '120363@g.us',
    groupName: 'Ops Group',
    status: 'active',
    targetingScopeId: 'ts_1',
    avoidAdmins: true,
    activeStreamId: null,
    createdAt: '2026-10-01T00:00:00.000Z',
    updatedAt: '2026-10-01T00:00:00.000Z',
    ...partial,
  }
}

const SAMPLE_TXT = [
  '[10/7/25, 2:14:03 PM] Ada Okonkwo: We need cheaper logistics for Lekki drops',
  '[10/7/25, 2:15:01 PM] Admin Guy: Please read the rules',
  '[10/7/25, 2:16:01 PM] Stranger Unknown: Anyone know a fleet vendor?',
  '[10/7/25, 2:17:01 PM] Ada Okonkwo: Still stuck on rider tracking',
].join('\n')

describe('ingest export archive', () => {
  beforeEach(() => {
    process.env.APP_MODE = 'demo'
    resetEnvCache()
    resetKvForTests()
  })

  afterEach(() => {
    resetKvForTests()
    resetEnvCache()
  })

  it('uses stable ids so re-ingest dedupes', () => {
    const line = parseChatExportText(SAMPLE_TXT)[0]!
    const a = stableExportMessageId('lsn_export', line)
    const b = stableExportMessageId('lsn_export', line)
    expect(a).toBe(b)
    expect(a.startsWith('exp_')).toBe(true)
  })

  it('resolves roster members and keeps unknowns as export: keys', () => {
    const roster = [
      member({ id: 'm1', channelUserId: '234801', name: 'Ada Okonkwo' }),
      member({ id: 'm2', channelUserId: '234802', name: 'Admin Guy', isAdmin: true }),
    ]
    expect(resolveExportSender('Ada Okonkwo', roster).memberId).toBe('m1')
    expect(resolveExportSender('Stranger Unknown', roster).senderId).toMatch(/^export:/)
  })

  it('writes full export into archive including unknown senders', async () => {
    const roster = [
      member({ id: 'm1', channelUserId: '234801', name: 'Ada Okonkwo' }),
      member({ id: 'm2', channelUserId: '234802', name: 'Admin Guy', isAdmin: true }),
    ]
    const result = await ingestChatExportToArchive({
      listener: listener(),
      text: SAMPLE_TXT,
      roster,
    })
    expect(result.parsedLines).toBe(4)
    expect(result.archiveAppended).toBe(4)
    expect(result.unknownSendersInArchive).toBe(1)
    expect(result.archiveMessageCount).toBe(4)

    const hits = await searchMessageArchive(result.index, 'fleet')
    expect(hits).toHaveLength(1)
    expect(hits[0]?.senderName).toBe('Stranger Unknown')

    const adaHits = await searchMessageArchive(result.index, 'logistics')
    expect(adaHits[0]?.senderId).toBe('234801')
  })

  it('dedupes when the same .txt is ingested twice', async () => {
    const roster = [member({ id: 'm1', channelUserId: '234801', name: 'Ada Okonkwo' })]
    const first = await ingestChatExportToArchive({
      listener: listener(),
      text: SAMPLE_TXT,
      roster,
    })
    const second = await ingestChatExportToArchive({
      listener: listener(),
      text: SAMPLE_TXT,
      roster,
    })
    expect(first.archiveAppended).toBe(4)
    expect(second.archiveAppended).toBe(0)
    expect(second.archiveSkipped).toBe(4)
    expect(second.archiveMessageCount).toBe(4)
  })

  it('builds lean roster patches and skips admins when avoidAdmins', () => {
    const roster = [
      member({ id: 'm1', channelUserId: '234801', name: 'Ada Okonkwo' }),
      member({ id: 'm2', channelUserId: '234802', name: 'Admin Guy', isAdmin: true }),
    ]
    const lines = parseChatExportText(SAMPLE_TXT)
    const mapped = linesToArchiveMessages({
      listenerId: 'lsn_export',
      lines,
      roster,
    })
    const patches = buildRosterPatchesFromExport({
      rosterBuckets: mapped.rosterBuckets,
      roster,
      avoidAdmins: true,
    })
    expect(patches.map((row) => row.memberId)).toEqual(['m1'])
    expect(patches[0]?.messages.length).toBeLessThanOrEqual(EXPORT_ROSTER_HISTORY_KEEP)
    expect(patches[0]?.messages.length).toBe(2)
  })

  it('keeps roster history lean when merging', () => {
    const existing = Array.from({ length: 6 }, (_, i) => ({
      id: `old_${i}`,
      text: `old ${i}`,
      time: `2026-09-0${i + 1}T10:00:00.000Z`,
      direction: 'received' as const,
    }))
    const incoming = Array.from({ length: 5 }, (_, i) => ({
      id: `new_${i}`,
      text: `new ${i}`,
      time: `2026-10-0${i + 1}T10:00:00.000Z`,
      direction: 'received' as const,
    }))
    const merged = mergeLeanRosterMessages(existing, incoming, 8)
    expect(merged).toHaveLength(8)
    expect(merged[0]?.id).toBe('old_3')
    expect(merged[merged.length - 1]?.id).toBe('new_4')
  })
})

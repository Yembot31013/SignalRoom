import { describe, expect, it } from 'vitest'
import { mapExportLinesToMembers, parseChatExportText } from '@/lib/channels/chat-export'
import type { GroupMember } from '@/lib/schemas'

function member(partial: Partial<GroupMember> & Pick<GroupMember, 'id' | 'channelUserId' | 'name'>): GroupMember {
  return {
    workspaceId: 'ws',
    listenerId: 'lsn',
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

describe('chat export', () => {
  it('parses whatsapp bracket lines', () => {
    const rows = parseChatExportText(
      '[10/7/25, 2:14:03 PM] Ada Okonkwo: need cheaper logistics\n[10/7/25, 2:15:01 PM] Bob: +1',
    )
    expect(rows).toHaveLength(2)
    expect(rows[0]?.senderRaw).toBe('Ada Okonkwo')
    expect(rows[0]?.text).toMatch(/logistics/i)
  })

  it('drops WhatsApp <Media omitted> stubs so they never become outreach pain', () => {
    const rows = parseChatExportText(
      [
        '[10/7/25, 2:14:03 PM] Ada Okonkwo: <Media omitted>',
        '[10/7/25, 2:15:01 PM] Ada Okonkwo: need cheaper logistics',
      ].join('\n'),
    )
    expect(rows).toHaveLength(1)
    expect(rows[0]?.text).toMatch(/logistics/i)
  })

  it('maps only roster members and skips admins when avoidAdmins', () => {
    const roster = [
      member({ id: 'm1', channelUserId: '234801', name: 'Ada Okonkwo' }),
      member({ id: 'm2', channelUserId: '234802', name: 'Admin Guy', isAdmin: true }),
    ]
    const lines = parseChatExportText(
      [
        '[10/7/25, 2:14:03 PM] Ada Okonkwo: need help',
        '[10/7/25, 2:15:01 PM] Admin Guy: rules',
        '[10/7/25, 2:16:01 PM] Stranger: hi',
      ].join('\n'),
    )
    const mapped = mapExportLinesToMembers({ lines, roster, avoidAdmins: true })
    expect(mapped.matchedMemberIds).toEqual(['m1'])
    expect(mapped.ignoredAdmins).toBe(1)
    expect(mapped.ignoredUnknown).toBe(1)
    expect(mapped.patches[0]?.messages).toHaveLength(1)
  })
})

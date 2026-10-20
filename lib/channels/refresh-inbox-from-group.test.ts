import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { refreshInboxFromGroupActivity } from '@/lib/channels/refresh-inbox-from-group'
import { resetEnvCache } from '@/lib/env'
import { resetKvForTests } from '@/lib/kv'
import { getLead, saveLead, saveMember } from '@/lib/repos'
import type { GroupMember, Lead } from '@/lib/schemas'

function lead(overrides: Partial<Lead> = {}): Lead {
  return {
    id: 'lead_1',
    workspaceId: 'ws_1',
    listenerId: 'lsn_1',
    name: '2349097679797',
    role: '',
    company: '',
    bio: '',
    source: 'whatsapp',
    listenerName: 'Gofernets Jobs',
    channel: 'whatsapp',
    phone: '2349097679797',
    handle: '2349097679797',
    inboxStatus: 'sent',
    threadLabel: 'Sent',
    flaggedAsHot: false,
    preview: 'Hi',
    timestamp: '2026-10-10T10:00:00.000Z',
    unread: false,
    starred: false,
    intentScore: 80,
    dealEstimate: '',
    signalQuote: 'Older route post',
    signalContext: 'fleet',
    reasons: [],
    currentDraft: '',
    leadApproval: 'approved',
    outreachDirection: 'Fleet ops',
    memberId: 'mem_1',
    messages: [
      {
        id: 'dm1',
        sender: 'agent',
        text: 'Hi — saw your ops posts.',
        time: '2026-10-10T10:00:00.000Z',
        status: 'sent',
      },
    ],
    notes: [],
    ...overrides,
  }
}

function member(overrides: Partial<GroupMember> = {}): GroupMember {
  return {
    id: 'mem_1',
    workspaceId: 'ws_1',
    listenerId: 'lsn_1',
    channelUserId: '2349097679797',
    name: 'ADL Express',
    company: '',
    messagesCount: 3,
    status: 'reached-out',
    aiMindCategory: 'already-reached',
    aiMindThought: 'Sent',
    inMind: false,
    inboxLeadId: 'lead_1',
    lastSnippet: 'Mile 2 to Ikorodu / VGC — DM best price',
    reasoning: '',
    messages: [
      {
        id: 'g1',
        text: 'Mile 2 to Ikorodu / VGC — DM best price',
        time: '2026-10-18T13:57:00.000Z',
        direction: 'received',
      },
    ],
    ...overrides,
  }
}

describe('refreshInboxFromGroupActivity', () => {
  beforeEach(() => {
    process.env.APP_MODE = 'demo'
    resetEnvCache()
    resetKvForTests()
  })

  afterEach(() => {
    resetKvForTests()
    resetEnvCache()
  })

  it('updates signal + strategy for inbox reply drafts without adding a fake DM', async () => {
    await saveLead(lead())
    await saveMember(member())

    const result = await refreshInboxFromGroupActivity(member())
    expect(result).toMatchObject({ updated: true, leadId: 'lead_1', action: 'reconsider' })

    const next = await getLead('lead_1')
    expect(next?.name).toBe('ADL Express')
    expect(next?.signalQuote).toContain('Mile 2 to Ikorodu')
    expect(next?.strategyNotes).toContain('Group signal update')
    expect(next?.notes.some((n) => n.text.includes('changed the picture'))).toBe(true)
    expect(next?.messages).toHaveLength(1)
    expect(next?.messages[0]?.id).toBe('dm1')
  })

  it('ignores duplicate quotes and parks mild crumbs without rewriting strategy', async () => {
    const quote = 'Mile 2 to Ikorodu / VGC — DM best price'
    await saveLead(lead({ signalQuote: quote, name: 'ADL Express' }))
    const dup = await refreshInboxFromGroupActivity(member({ lastSnippet: quote }))
    expect(dup).toMatchObject({ updated: false, action: 'ignore' })

    await saveLead(
      lead({
        signalQuote: 'We are available for Lagos jobs',
        name: 'ADL Express',
        strategyNotes: '[prior] Fleet angle',
      }),
    )
    const kept = await refreshInboxFromGroupActivity(
      member({ lastSnippet: 'Still covering Lekki this week' }),
    )
    expect(kept).toMatchObject({ updated: true, action: 'keep' })
    const next = await getLead('lead_1')
    expect(next?.strategyNotes).toBe('[prior] Fleet angle')
    expect(next?.signalQuote).toBe('We are available for Lagos jobs')
    expect(next?.notes.some((n) => n.text.includes('Group crumb (kept)'))).toBe(true)
  })
})

import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { resetEnvCache } from '@/lib/env'
import { resetKvForTests } from '@/lib/kv'
import { syncLeadContactFromMember } from '@/lib/leads/sync-lead-contact'
import { getLead, getMember, saveLead, saveMember } from '@/lib/repos'
import type { Lead } from '@/lib/schemas'

function lead(overrides: Partial<Lead> = {}): Lead {
  return {
    id: 'lead_mrs',
    workspaceId: 'ws_1',
    listenerId: 'lsn_1',
    memberId: 'mem_mrs',
    name: 'Mrs.O',
    role: '',
    company: '',
    bio: '',
    source: 'whatsapp',
    listenerName: 'Fleet',
    channel: 'whatsapp',
    phone: '19383003619447',
    handle: '19383003619447',
    inboxStatus: 'needs-reply',
    threadLabel: 'Needs reply',
    flaggedAsHot: false,
    preview: 'draft',
    timestamp: '2026-10-15T10:00:00.000Z',
    unread: false,
    starred: false,
    intentScore: 80,
    dealEstimate: '',
    signalQuote: '',
    signalContext: '',
    reasons: [],
    currentDraft: 'Hi Mrs.O…',
    leadApproval: 'pending',
    messages: [],
    notes: [],
    ...overrides,
  }
}

describe('syncLeadContactFromMember', () => {
  beforeEach(() => {
    process.env.APP_MODE = 'demo'
    resetEnvCache()
    resetKvForTests()
  })

  afterEach(() => {
    resetKvForTests()
    resetEnvCache()
  })

  it('rewrites stale LID phone/handle to the healed member number', async () => {
    await saveLead(lead())
    await saveMember({
      id: 'mem_mrs',
      workspaceId: 'ws_1',
      listenerId: 'lsn_1',
      channelUserId: '2348085822880',
      name: 'Mrs.O',
      company: '',
      messagesCount: 1,
      status: 'high-intent',
      aiMindCategory: 'should-reach',
      aiMindThought: 'fleet hire',
      inMind: true,
      inboxLeadId: 'lead_mrs',
      lastSnippet: 'Call or WhatsApp: 080',
      reasoning: '',
      messages: [],
    })

    const { lead: synced, sendable } = await syncLeadContactFromMember(
      (await getLead('lead_mrs'))!,
      (await getMember('mem_mrs'))!,
    )
    expect(sendable).toBe('2348085822880')
    expect(synced.phone).toBe('2348085822880')
    expect(synced.handle).toBe('2348085822880')
    expect((await getLead('lead_mrs'))?.phone).toBe('2348085822880')
  })
})

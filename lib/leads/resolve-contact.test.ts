import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { resolveContact } from '@/lib/leads/resolve-contact'
import { resetEnvCache } from '@/lib/env'
import { resetKvForTests } from '@/lib/kv'
import { keys, saveLead, saveListener, saveMember, saveScheduledSend } from '@/lib/repos'
import { getKv } from '@/lib/kv'
import type { Lead } from '@/lib/schemas'
import { nowIso } from '@/lib/schemas'

function lead(overrides: Partial<Lead> = {}): Lead {
  return {
    id: 'lead_ref',
    workspaceId: 'ws_1',
    listenerId: 'lsn_1',
    name: 'Bola',
    role: '',
    company: '',
    bio: '',
    source: 'whatsapp',
    listenerName: 'Lagos ops',
    channel: 'whatsapp',
    phone: '2348099990000',
    handle: '2348099990000',
    inboxStatus: 'sent',
    threadLabel: 'Sent',
    flaggedAsHot: false,
    preview: 'hi',
    timestamp: '2026-10-06T10:00:00.000Z',
    unread: false,
    starred: false,
    intentScore: 40,
    dealEstimate: '',
    signalQuote: '',
    signalContext: '',
    reasons: [],
    currentDraft: '',
    leadApproval: 'approved',
    messages: [],
    notes: [],
    ...overrides,
  }
}

describe('resolveContact', () => {
  beforeEach(async () => {
    process.env.APP_MODE = 'demo'
    resetEnvCache()
    resetKvForTests()
    await saveListener({
      id: 'lsn_1',
      workspaceId: 'ws_1',
      slug: 'lagos-ops',
      name: 'Lagos ops',
      channel: 'whatsapp',
      status: 'active',
      groupId: '120363@g.us',
      avoidAdmins: true,
      activeStreamId: null,
      createdAt: '2026-10-06T10:00:00.000Z',
      updatedAt: '2026-10-06T10:00:00.000Z',
    })
  })

  afterEach(() => {
    resetKvForTests()
    resetEnvCache()
  })

  it('returns unknown for a fresh number', async () => {
    const result = await resolveContact({
      workspaceId: 'ws_1',
      listenerId: 'lsn_1',
      phoneOrText: 'His ops lead is 08011112222',
    })
    expect(result.handle).toBe('2348011112222')
    expect(result.status).toBe('unknown')
  })

  it('returns on_roster when the number is on the listener roster but not an inbox lead', async () => {
    await saveMember({
      id: 'mem_clement',
      workspaceId: 'ws_1',
      listenerId: 'lsn_1',
      channelUserId: '2349152696470',
      name: '2349152696470',
      company: '',
      messagesCount: 3,
      status: 'passive',
      aiMindCategory: 'passive',
      aiMindThought: '',
      lastSnippet: 'ibeju-lekki jobs',
      reasoning: '',
      messages: [],
      lastActiveAt: nowIso(),
    })
    const result = await resolveContact({
      workspaceId: 'ws_1',
      listenerId: 'lsn_1',
      phoneOrText: '2349152696470',
    })
    expect(result.status).toBe('on_roster')
    expect(result.rosterMemberId).toBe('mem_clement')
    expect(result.note).toMatch(/roster/i)
    expect(result.note).not.toMatch(/safe to open a referral/i)
  })

  it('finds an existing lead and scheduled outbound', async () => {
    await saveLead(
      lead({
        id: 'lead_existing',
        phone: '2348011112222',
        handle: '2348011112222',
        name: 'Chidi Ops',
        autoReply: {
          scheduledAt: '2026-10-11T08:00:00.000Z',
          draft: 'Hi Chidi…',
        },
      }),
    )
    await saveScheduledSend({
      id: 'snd_1',
      workspaceId: 'ws_1',
      listenerId: 'lsn_1',
      leadId: 'lead_existing',
      channel: 'whatsapp',
      kind: 'direct',
      purpose: 'first-dm',
      to: '2348011112222',
      body: 'Hi Chidi, saw your fleet note…',
      status: 'queued',
      notBefore: '2026-10-11T08:00:00.000Z',
      createdAt: '2026-10-10T18:00:00.000Z',
    })

    const result = await resolveContact({
      workspaceId: 'ws_1',
      listenerId: 'lsn_1',
      phoneOrText: '+234 801 111 2222',
    })
    expect(result.status).toBe('scheduled')
    expect(result.leadId).toBe('lead_existing')
    expect(result.leadName).toBe('Chidi Ops')
    expect(result.pendingSends).toHaveLength(1)
  })

  it('marks already_sent when system DM key exists', async () => {
    await getKv().set(keys.systemDmInitiated('whatsapp', '2348077778888'), 'lead_old')
    const result = await resolveContact({
      workspaceId: 'ws_1',
      listenerId: 'lsn_1',
      phoneOrText: '2348077778888',
    })
    expect(result.status).toBe('already_sent')
    expect(result.systemDmInitiated).toBe(true)
  })
})

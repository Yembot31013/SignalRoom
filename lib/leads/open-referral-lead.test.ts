import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { openReferralLead } from '@/lib/leads/open-referral-lead'
import { resetEnvCache } from '@/lib/env'
import { getKv, resetKvForTests } from '@/lib/kv'
import { getLead, keys, saveLead, saveListener, saveScheduledSend } from '@/lib/repos'
import type { Lead } from '@/lib/schemas'

function referrer(overrides: Partial<Lead> = {}): Lead {
  return {
    id: 'lead_referrer',
    workspaceId: 'ws_1',
    listenerId: 'lsn_1',
    name: 'Ada',
    role: 'Ops',
    company: 'Fleet Co',
    bio: '',
    source: 'whatsapp',
    listenerName: 'Lagos ops',
    channel: 'whatsapp',
    phone: '2348000000001',
    handle: '2348000000001',
    inboxStatus: 'got-reply',
    threadLabel: 'Hot',
    flaggedAsHot: true,
    preview: 'here is my guy',
    timestamp: '2026-10-06T10:00:00.000Z',
    unread: false,
    starred: false,
    intentScore: 70,
    dealEstimate: '',
    signalQuote: '',
    signalContext: '',
    reasons: [],
    currentDraft: '',
    leadApproval: 'approved',
    messages: [
      {
        id: 'msg_in',
        sender: 'lead',
        text: 'Talk to Chidi 08012345678',
        time: '2026-10-06T10:00:00.000Z',
      },
    ],
    notes: [],
    ...overrides,
  }
}

describe('openReferralLead', () => {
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
    await saveLead(referrer())
  })

  afterEach(() => {
    resetKvForTests()
    resetEnvCache()
  })

  it('creates a pending referral lead and badges the referrer', async () => {
    const result = await openReferralLead({
      workspaceId: 'ws_1',
      listenerId: 'lsn_1',
      referrerLeadId: 'lead_referrer',
      phoneOrText: 'Talk to Chidi 08012345678',
      contactName: 'Chidi',
      draft: 'Hi Chidi, Ada mentioned you run fleet ops in Lekki…',
      outreachDirection: 'Warm intro via Ada — ask how they source riders',
      reason: 'Ada shared ops contact after fleet chat',
    })

    expect(result.ok).toBe(true)
    expect(result.created).toBe(true)
    expect(result.handle).toBe('2348012345678')
    expect(result.leadId).toBeTruthy()

    const created = await getLead(result.leadId!)
    expect(created?.leadApproval).toBe('pending')
    expect(created?.memberId).toBeUndefined()
    expect(created?.source).toMatch(/Referral via Ada/)
    expect(created?.messages.some((m) => m.systemKind === 'referral_opened')).toBe(true)

    const referrerLead = await getLead('lead_referrer')
    const badge = referrerLead?.messages.find((m) => m.systemKind === 'referral_opened')
    expect(badge?.relatedLeadId).toBe(result.leadId)
    expect(badge?.text).toMatch(/Opened referral thread/i)
    expect(referrerLead?.preview).toBe('here is my guy')
    expect(referrerLead?.timestamp).toBe('2026-10-06T10:00:00.000Z')

    const indexed = await getKv().get(keys.leadByHandle('whatsapp', '2348012345678'))
    expect(indexed).toBe(result.leadId)
  })

  it('does not duplicate when the contact is already scheduled', async () => {
    await saveLead(
      referrer({
        id: 'lead_existing',
        name: 'Chidi',
        phone: '2348012345678',
        handle: '2348012345678',
        inboxStatus: 'sent',
        threadLabel: 'Sent',
        flaggedAsHot: false,
        messages: [],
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
      to: '2348012345678',
      body: 'Hi Chidi…',
      status: 'queued',
      notBefore: '2026-10-11T08:00:00.000Z',
      createdAt: '2026-10-10T18:00:00.000Z',
    })

    const result = await openReferralLead({
      workspaceId: 'ws_1',
      listenerId: 'lsn_1',
      referrerLeadId: 'lead_referrer',
      phoneOrText: '08012345678',
      contactName: 'Chidi',
      draft: 'Hi Chidi, Ada mentioned you…',
      outreachDirection: 'Warm intro via Ada',
      reason: 'Shared again',
    })

    expect(result.ok).toBe(true)
    expect(result.created).toBe(false)
    expect(result.leadId).toBe('lead_existing')
    expect(result.status).toBe('scheduled')

    const referrerLead = await getLead('lead_referrer')
    expect(referrerLead?.messages.some((m) => m.systemKind === 'referral_existing')).toBe(true)
  })
})

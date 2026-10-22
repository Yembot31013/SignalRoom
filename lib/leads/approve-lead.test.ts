import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { resetEnvCache } from '@/lib/env'
import { resetKvForTests } from '@/lib/kv'
import { applyLeadApproval } from '@/lib/leads/approve-lead'
import { AppError } from '@/lib/errors'
import { getLead, getMember, saveLead, saveMember } from '@/lib/repos'
import { saveWorkspaceSchedule } from '@/lib/repos/schedule-repo'
import { listWorkspaceSends } from '@/lib/repos/send-repo'
import type { Lead } from '@/lib/schemas'

vi.mock('@/lib/schedule/start-outreach-workflow', () => ({
  startOutreachWorkflow: vi.fn(async () => ({ runId: 'run_test', send: null })),
}))

vi.mock('@/lib/leads/warm-telegram-dm', () => ({
  warmTelegramDmPeer: vi.fn(async () => ({
    ready: true,
    lead: { id: 'lead_tg' },
    accessHash: '9876543210',
  })),
}))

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
    signalContext: 'Mrs.O + fleet',
    reasons: [],
    currentDraft:
      'Hi Mrs.O, saw your post looking for an experienced dispatch rider. Worth a quick chat?',
    outreachDirection: 'Mrs.O + fleet + hiring riders for fleet + first-DM about dispatch',
    leadApproval: 'pending',
    messages: [],
    notes: [],
    ...overrides,
  }
}

describe('applyLeadApproval', () => {
  beforeEach(async () => {
    process.env.APP_MODE = 'demo'
    resetEnvCache()
    resetKvForTests()
    await saveWorkspaceSchedule({
      workspaceId: 'ws_1',
      windows: [
        {
          id: 'win_1',
          label: 'Lagos mornings',
          timeZone: 'Africa/Lagos',
          days: [1, 2, 3, 4, 5],
          startHour: 9,
          endHour: 12,
        },
      ],
      staggerMinutes: 8,
      quietFollowUpDays: 5,
      maxFollowUps: 2,
      updatedAt: '2026-10-15T00:00:00.000Z',
    })
  })

  afterEach(() => {
    resetKvForTests()
    resetEnvCache()
  })

  it('approves using the healed member number when the lead still has a LID', async () => {
    await saveLead(lead())
    await saveMember({
      id: 'mem_mrs',
      workspaceId: 'ws_1',
      listenerId: 'lsn_1',
      channelUserId: '2348085822880',
      name: 'Mrs.O',
      company: '',
      messagesCount: 1,
      status: 'evaluating',
      aiMindCategory: 'should-reach',
      aiMindThought: 'fleet hire',
      inMind: true,
      inboxLeadId: 'lead_mrs',
      proposedDraft: lead().currentDraft,
      outreachDirection: lead().outreachDirection,
      lastSnippet: 'Dispatch rider needed',
      reasoning: '',
      messages: [],
    })

    const result = await applyLeadApproval({
      lead: (await getLead('lead_mrs'))!,
      workspaceId: 'ws_1',
      decision: 'approved',
    })

    expect(result.lead.phone).toBe('2348085822880')
    expect(result.lead.handle).toBe('2348085822880')
    expect(result.lead.leadApproval).toBe('approved')
    expect(result.scheduledSend?.to).toBe('2348085822880')

    const sends = await listWorkspaceSends('ws_1')
    expect(sends[0]?.to).toBe('2348085822880')

    const member = await getMember('mem_mrs')
    expect(member?.status).toBe('high-intent')
    expect(member?.needsMindReview).toBe(false)
  })

  it('prepares Telegram peer at Mind approve and caches access_hash', async () => {
    const { warmTelegramDmPeer } = await import('@/lib/leads/warm-telegram-dm')
    await saveLead(
      lead({
        id: 'lead_tg',
        memberId: 'mem_tg',
        channel: 'telegram',
        source: 'telegram',
        phone: '1332060747',
        handle: '1332060747',
      }),
    )

    const result = await applyLeadApproval({
      lead: (await getLead('lead_tg'))!,
      workspaceId: 'ws_1',
      decision: 'approved',
    })

    expect(warmTelegramDmPeer).toHaveBeenCalledWith({
      leadId: 'lead_tg',
      workspaceId: 'ws_1',
      persist: false,
    })
    expect(result.lead.telegramAccessHash).toBe('9876543210')
    expect(result.lead.notes.some((n) => /peer prepared at approve/i.test(n.text))).toBe(true)
  })

  it('refuses a second first DM once the lead already owns a thread', async () => {
    await saveLead(lead({ leadApproval: 'approved', inboxStatus: 'got-reply' }))
    await expect(
      applyLeadApproval({
        lead: (await getLead('lead_mrs'))!,
        workspaceId: 'ws_1',
        decision: 'approved',
      }),
    ).rejects.toBeInstanceOf(AppError)
  })
})

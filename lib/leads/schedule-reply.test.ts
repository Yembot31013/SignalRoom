import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { resetEnvCache } from '@/lib/env'
import { resetKvForTests } from '@/lib/kv'
import { scheduleLeadReply } from '@/lib/leads/schedule-reply'
import { getLead, saveLead } from '@/lib/repos'
import { saveWorkspaceSchedule } from '@/lib/repos/schedule-repo'
import { listWorkspaceSends } from '@/lib/repos/send-repo'
import type { Lead } from '@/lib/schemas'

vi.mock('@/lib/schedule/deliver-send', () => ({
  deliverScheduledSend: vi.fn(async (sendId: string) => ({
    status: 'sent' as const,
    sendId,
    reason: 'delivered' as const,
  })),
}))

function lead(overrides: Partial<Lead> = {}): Lead {
  return {
    id: 'lead_1',
    workspaceId: 'ws_1',
    listenerId: 'lsn_1',
    name: 'Gidiswift Logistics',
    role: '',
    company: 'Gidiswift',
    bio: '',
    source: 'whatsapp',
    listenerName: 'Jobs',
    channel: 'whatsapp',
    phone: '2348109200959',
    handle: '2348109200959',
    inboxStatus: 'needs-reply',
    threadLabel: 'Interested',
    flaggedAsHot: false,
    preview: "Yes, we're into logistics",
    timestamp: '2026-10-12T08:36:03.000Z',
    unread: true,
    starred: false,
    intentScore: 80,
    dealEstimate: '',
    signalQuote: '',
    signalContext: '',
    reasons: [],
    currentDraft: 'Happy to share how dispatch works for Abuja fleets.',
    leadApproval: 'approved',
    messages: [
      {
        id: 'out.1',
        sender: 'agent',
        text: 'Hi',
        time: '2026-10-12T08:30:00.000Z',
        status: 'delivered',
      },
      {
        id: 'in.1',
        sender: 'lead',
        text: "Yes, we're into logistics",
        time: '2026-10-12T08:36:03.000Z',
      },
    ],
    notes: [],
    ...overrides,
  }
}

describe('scheduleLeadReply', () => {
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
      updatedAt: '2026-10-12T00:00:00.000Z',
    })
    await saveLead(lead())
  })

  afterEach(() => {
    resetKvForTests()
    resetEnvCache()
  })

  it('queues a manual reply into the next send window and sets autoReply ETA', async () => {
    const result = await scheduleLeadReply({
      leadId: 'lead_1',
      workspaceId: 'ws_1',
      mode: 'schedule',
    })
    expect(result.delivered).toBe(false)
    expect(result.scheduledAt).toBeTruthy()
    expect(result.scheduledSend.purpose).toBe('manual')
    expect(result.scheduledSend.status).toBe('queued')
    const next = await getLead('lead_1')
    expect(next?.autoReply?.scheduledAt).toBe(result.scheduledAt)
    // Preserve Interested instead of overwriting with Reply scheduled.
    expect(next?.threadLabel).toBe('Interested')
    expect(await listWorkspaceSends('ws_1')).toHaveLength(1)
  })

  it('send-now delivers immediately', async () => {
    const result = await scheduleLeadReply({
      leadId: 'lead_1',
      workspaceId: 'ws_1',
      mode: 'now',
      draft: 'Here is a short note on dispatch.',
    })
    expect(result.mode).toBe('now')
    expect(result.delivered).toBe(true)
  })
})

import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { resetEnvCache } from '@/lib/env'
import { resetKvForTests } from '@/lib/kv'
import { ensureLeadReplyDraft } from '@/lib/leads/ensure-reply-draft'
import { getLead, saveLead } from '@/lib/repos'
import { saveWorkspaceSchedule } from '@/lib/repos/schedule-repo'
import { listWorkspaceSends } from '@/lib/repos/send-repo'
import type { Lead } from '@/lib/schemas'

function lead(overrides: Partial<Lead> = {}): Lead {
  return {
    id: 'lead_1',
    workspaceId: 'ws_1',
    listenerId: 'lsn_1',
    name: 'Gidiswift Logistics',
    role: '',
    company: 'Gidiswift Logistics',
    bio: '',
    source: 'whatsapp',
    listenerName: 'Lagos ops',
    channel: 'whatsapp',
    phone: '2348109200959',
    handle: '2348109200959',
    inboxStatus: 'needs-reply',
    threadLabel: 'Needs reply',
    flaggedAsHot: false,
    preview: "Yes, we're into logistics",
    timestamp: '2026-10-12T08:36:03.000Z',
    unread: true,
    starred: false,
    intentScore: 80,
    dealEstimate: '',
    signalQuote: "We're available for all your Abuja deliveries.",
    signalContext: 'Fleet angle',
    reasons: [],
    currentDraft: '',
    leadApproval: 'approved',
    outreachDirection: 'Fleet angle: pitch dispatch software.',
    messages: [
      {
        id: 'out.1',
        sender: 'agent',
        text: 'Hi — saw you posting as Gidiswift.',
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

describe('ensureLeadReplyDraft', () => {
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
  })

  afterEach(() => {
    resetKvForTests()
    resetEnvCache()
  })

  it('reuses an existing currentDraft without regenerating and auto-queues it', async () => {
    await saveLead(lead({ currentDraft: 'Existing reply draft for Abuja fleets.' }))
    const result = await ensureLeadReplyDraft('lead_1')
    expect(result).toMatchObject({
      draft: 'Existing reply draft for Abuja fleets.',
      generated: false,
      blocked: false,
    })
    expect(result.scheduledAt).toBeTruthy()
    expect((await getLead('lead_1'))?.autoReply?.scheduledAt).toBe(result.scheduledAt)
    expect(await listWorkspaceSends('ws_1')).toHaveLength(1)
  })

  it('generates and persists a reply draft when the thread needs a reply', async () => {
    await saveLead(lead())
    const result = await ensureLeadReplyDraft('lead_1')
    expect(result.generated).toBe(true)
    expect(result.blocked).toBe(false)
    expect(result.draft.length).toBeGreaterThan(20)
    expect((await getLead('lead_1'))?.currentDraft).toBe(result.draft)
    expect(result.scheduledAt).toBeTruthy()
    expect(await listWorkspaceSends('ws_1')).toHaveLength(1)
  })

  it('does not draft or queue after they say not interested', async () => {
    await saveLead(
      lead({
        threadLabel: 'Hot',
        flaggedAsHot: true,
        inboxStatus: 'needs-reply',
        messages: [
          {
            id: 'out.1',
            sender: 'agent',
            text: 'Here is the clip.',
            time: '2026-10-26T16:53:00.000Z',
          },
          {
            id: 'in.1',
            sender: 'lead',
            text: "Please I'm not interested",
            time: '2026-10-26T18:06:00.000Z',
          },
        ],
      }),
    )
    const result = await ensureLeadReplyDraft('lead_1')
    expect(result).toMatchObject({ draft: '', generated: false, reasons: ['closed'] })
    expect((await getLead('lead_1'))?.currentDraft).toBe('')
    expect(await listWorkspaceSends('ws_1')).toHaveLength(0)
  })

  it('skips generation when the lead has not replied yet', async () => {
    await saveLead(
      lead({
        inboxStatus: 'sent',
        threadLabel: 'Sent',
        messages: [
          {
            id: 'out.1',
            sender: 'agent',
            text: 'Hi',
            time: '2026-10-12T08:30:00.000Z',
          },
        ],
      }),
    )
    const result = await ensureLeadReplyDraft('lead_1')
    expect(result).toMatchObject({ draft: '', generated: false })
    expect((await getLead('lead_1'))?.currentDraft).toBe('')
  })
})

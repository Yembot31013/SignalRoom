import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { resetEnvCache } from '@/lib/env'
import { resetKvForTests } from '@/lib/kv'
import { ensureLeadReplyDraft } from '@/lib/leads/ensure-reply-draft'
import { getLead, saveLead } from '@/lib/repos'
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
  beforeEach(() => {
    process.env.APP_MODE = 'demo'
    resetEnvCache()
    resetKvForTests()
  })

  afterEach(() => {
    resetKvForTests()
    resetEnvCache()
  })

  it('reuses an existing currentDraft without regenerating', async () => {
    await saveLead(lead({ currentDraft: 'Existing reply draft' }))
    const result = await ensureLeadReplyDraft('lead_1')
    expect(result).toMatchObject({
      draft: 'Existing reply draft',
      generated: false,
      blocked: false,
    })
  })

  it('generates and persists a reply draft when the thread needs a reply', async () => {
    await saveLead(lead())
    const result = await ensureLeadReplyDraft('lead_1')
    expect(result.generated).toBe(true)
    expect(result.blocked).toBe(false)
    expect(result.draft.length).toBeGreaterThan(20)
    expect((await getLead('lead_1'))?.currentDraft).toBe(result.draft)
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

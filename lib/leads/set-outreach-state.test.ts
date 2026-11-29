import { beforeEach, describe, expect, it, vi } from 'vitest'

const getLead = vi.fn()
const saveLead = vi.fn()
const cancelQueuedSendsForLead = vi.fn()
const cancelPendingQuietFollowUpsForLead = vi.fn()

vi.mock('@/lib/repos', () => ({
  getLead: (...args: unknown[]) => getLead(...args),
  saveLead: (...args: unknown[]) => saveLead(...args),
}))

vi.mock('@/lib/schedule/cancel-send', () => ({
  cancelQueuedSendsForLead: (...args: unknown[]) => cancelQueuedSendsForLead(...args),
}))

vi.mock('@/lib/schedule/cancel-quiet-followups', () => ({
  cancelPendingQuietFollowUpsForLead: (...args: unknown[]) =>
    cancelPendingQuietFollowUpsForLead(...args),
}))

import { setLeadOutreachState } from '@/lib/leads/set-outreach-state'
import type { Lead } from '@/lib/schemas'

function lead(partial: Partial<Lead> = {}): Lead {
  return {
    id: 'lead_1',
    workspaceId: 'ws',
    listenerId: 'lsn',
    name: 'Ada',
    role: '',
    company: '',
    bio: '',
    source: 'group',
    listenerName: 'Jobs',
    channel: 'whatsapp',
    phone: '234801',
    handle: '234801',
    inboxStatus: 'needs-reply',
    threadLabel: 'Needs reply',
    flaggedAsHot: false,
    preview: 'hi',
    timestamp: '2026-10-01T00:00:00.000Z',
    unread: false,
    starred: false,
    intentScore: 40,
    dealEstimate: '',
    signalQuote: '',
    signalContext: '',
    reasons: [],
    currentDraft: 'some draft',
    leadApproval: 'approved',
    messages: [],
    notes: [],
    autoReply: { scheduledAt: '2026-10-02T00:00:00.000Z', draft: 'queued' },
    ...partial,
  }
}

describe('setLeadOutreachState', () => {
  beforeEach(() => {
    getLead.mockReset()
    saveLead.mockReset()
    cancelQueuedSendsForLead.mockReset()
    cancelPendingQuietFollowUpsForLead.mockReset()
    cancelQueuedSendsForLead.mockResolvedValue(2)
    cancelPendingQuietFollowUpsForLead.mockResolvedValue({ cancelled: 1, sendIds: ['snd_1'] })
    saveLead.mockImplementation(async (row: Lead) => row)
  })

  it('pauses outreach and clears drafts/queues', async () => {
    getLead.mockResolvedValue(lead())
    const result = await setLeadOutreachState({
      leadId: 'lead_1',
      workspaceId: 'ws',
      action: 'pause',
    })
    expect(result.ok).toBe(true)
    expect(result.cancelledSends).toBe(2)
    expect(saveLead).toHaveBeenCalledWith(
      expect.objectContaining({
        outreachPaused: true,
        currentDraft: '',
        autoReply: undefined,
      }),
    )
  })

  it('marks closed as not interested', async () => {
    getLead.mockResolvedValue(lead())
    const result = await setLeadOutreachState({
      leadId: 'lead_1',
      workspaceId: 'ws',
      action: 'mark_closed',
    })
    expect(result.ok).toBe(true)
    expect(saveLead).toHaveBeenCalledWith(
      expect.objectContaining({
        outreachPaused: true,
        threadLabel: 'Not interested',
      }),
    )
  })

  it('resumes without cancelling', async () => {
    getLead.mockResolvedValue(lead({ outreachPaused: true }))
    const result = await setLeadOutreachState({
      leadId: 'lead_1',
      workspaceId: 'ws',
      action: 'resume',
    })
    expect(result.ok).toBe(true)
    expect(cancelQueuedSendsForLead).not.toHaveBeenCalled()
    expect(saveLead).toHaveBeenCalledWith(
      expect.objectContaining({
        outreachPaused: false,
      }),
    )
  })
})

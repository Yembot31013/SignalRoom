import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/channels/live-member-evaluate', () => ({
  evaluateLiveGroupSpeaker: vi.fn(async () => ({ ran: true, addedToMind: false })),
}))
vi.mock('@/lib/leads/refresh-queued-reply', () => ({
  refreshQueuedReplyOnInbound: vi.fn(async () => ({
    acted: true,
    action: 'updated',
    note: 'ok',
  })),
}))

import { evaluateLiveGroupSpeaker } from '@/lib/channels/live-member-evaluate'
import { refreshQueuedReplyOnInbound } from '@/lib/leads/refresh-queued-reply'
import { runWebhookAfterWork } from '@/lib/channels/webhook-after'

describe('runWebhookAfterWork', () => {
  beforeEach(() => {
    vi.mocked(evaluateLiveGroupSpeaker).mockClear()
    vi.mocked(refreshQueuedReplyOnInbound).mockClear()
  })

  it('runs live evaluate and queued-reply refresh from ingest pending fields', async () => {
    await runWebhookAfterWork({
      accepted: true,
      reason: 'stored_group',
      pendingLiveEvaluateMemberIds: ['mem_1', 'mem_2'],
      pendingQueuedReplyRefreshLeadId: 'lead_1',
    })
    expect(evaluateLiveGroupSpeaker).toHaveBeenCalledWith('mem_1')
    expect(evaluateLiveGroupSpeaker).toHaveBeenCalledWith('mem_2')
    expect(refreshQueuedReplyOnInbound).toHaveBeenCalledWith('lead_1')
  })

  it('no-ops when nothing is pending', async () => {
    await runWebhookAfterWork({ accepted: true, reason: 'duplicate' })
    expect(evaluateLiveGroupSpeaker).not.toHaveBeenCalled()
    expect(refreshQueuedReplyOnInbound).not.toHaveBeenCalled()
  })
})

import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/repos/send-repo', () => ({
  listWorkspaceSends: vi.fn(),
}))

vi.mock('@/lib/repos', () => ({
  getLead: vi.fn(),
}))

import { getLead } from '@/lib/repos'
import { listWorkspaceSends } from '@/lib/repos/send-repo'
import { createListScheduledSendsTool } from '@/lib/agent/tools/list-scheduled-sends'

describe('listScheduledSends', () => {
  beforeEach(() => {
    vi.mocked(listWorkspaceSends).mockReset()
    vi.mocked(getLead).mockReset()
  })

  it('returns pending outbound for this listener and ignores other listeners', async () => {
    vi.mocked(listWorkspaceSends).mockResolvedValue([
      {
        id: 'snd_1',
        workspaceId: 'ws_1',
        listenerId: 'lsn_1',
        leadId: 'lead_1',
        channel: 'whatsapp',
        kind: 'direct',
        purpose: 'first-dm',
        to: '2348100164055',
        body: 'Hi there, noticed your riders…',
        status: 'queued',
        notBefore: '2026-10-08T08:00:00.000Z',
        reason: 'Approved — durable workflow waiting for local send window',
        workflowRunId: 'wrun_1',
        createdAt: '2026-10-07T18:00:00.000Z',
      },
      {
        id: 'snd_other',
        workspaceId: 'ws_1',
        listenerId: 'lsn_other',
        leadId: 'lead_x',
        channel: 'whatsapp',
        kind: 'direct',
        purpose: 'first-dm',
        to: '999',
        body: 'Other listener',
        status: 'queued',
        notBefore: '2026-10-08T08:00:00.000Z',
        createdAt: '2026-10-07T18:00:00.000Z',
      },
      {
        id: 'snd_sent',
        workspaceId: 'ws_1',
        listenerId: 'lsn_1',
        leadId: 'lead_2',
        channel: 'whatsapp',
        kind: 'direct',
        purpose: 'first-dm',
        to: '2348109200959',
        body: 'Already gone',
        status: 'sent',
        notBefore: '2026-10-06T08:00:00.000Z',
        createdAt: '2026-10-06T07:00:00.000Z',
      },
    ])
    vi.mocked(getLead).mockResolvedValue({
      id: 'lead_1',
      name: '2348100164055',
    } as never)

    const tool = createListScheduledSendsTool({ workspaceId: 'ws_1', listenerId: 'lsn_1' })
    const result = await tool.execute({
      reason: 'operator asked what is on schedule',
    })

    expect(result.pendingCount).toBe(1)
    expect(result.total).toBe(1)
    expect(result.sends).toHaveLength(1)
    expect(result.sends[0]?.sendId).toBe('snd_1')
    expect(result.sends[0]?.status).toBe('queued')
    expect(result.sends[0]?.notBefore).toBe('2026-10-08T08:00:00.000Z')
    expect(result.note).toMatch(/pending outbound/i)
  })
})

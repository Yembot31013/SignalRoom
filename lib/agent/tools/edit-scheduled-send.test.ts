import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { createEditScheduledSendTool } from '@/lib/agent/tools/edit-scheduled-send'
import { resetEnvCache } from '@/lib/env'
import { resetKvForTests } from '@/lib/kv'
import { saveLead } from '@/lib/repos'
import { saveWorkspaceSchedule } from '@/lib/repos/schedule-repo'
import { getScheduledSend, saveScheduledSend } from '@/lib/repos/send-repo'
import type { Lead } from '@/lib/schemas'

describe('editScheduledSend tool', () => {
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
    await saveLead({
      id: 'lead_1',
      workspaceId: 'ws_1',
      listenerId: 'lsn_1',
      name: 'Gidiswift',
      role: '',
      company: '',
      bio: '',
      source: 'whatsapp',
      listenerName: 'Jobs',
      channel: 'whatsapp',
      phone: '2348109200959',
      handle: '2348109200959',
      inboxStatus: 'needs-reply',
      threadLabel: 'Interested',
      flaggedAsHot: false,
      preview: 'hi',
      timestamp: '2026-10-12T08:00:00.000Z',
      unread: true,
      starred: false,
      intentScore: 80,
      dealEstimate: '',
      signalQuote: '',
      signalContext: '',
      reasons: [],
      currentDraft: 'Old body text here.',
      leadApproval: 'approved',
      messages: [],
      notes: [],
    } satisfies Lead)
    await saveScheduledSend({
      id: 'snd_1',
      workspaceId: 'ws_1',
      listenerId: 'lsn_1',
      leadId: 'lead_1',
      channel: 'whatsapp',
      kind: 'direct',
      purpose: 'manual',
      to: '2348109200959',
      body: 'Old body text here.',
      status: 'queued',
      notBefore: '2026-10-13T08:00:00.000Z',
      createdAt: '2026-10-12T08:00:00.000Z',
    })
  })

  afterEach(() => {
    resetKvForTests()
    resetEnvCache()
  })

  it('lets the listener agent rewrite a queued send body', async () => {
    const tool = createEditScheduledSendTool({ workspaceId: 'ws_1', listenerId: 'lsn_1' })
    const result = await tool.execute({
      sendId: 'snd_1',
      body: 'Fresh reply about fleet dispatch for Abuja.',
      reason: 'operator asked to soften the tone',
    })
    expect(result.ok).toBe(true)
    expect((await getScheduledSend('snd_1'))?.body).toMatch(/Fresh reply/)
  })
})

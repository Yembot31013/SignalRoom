import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { resetEnvCache } from '@/lib/env'
import { resetKvForTests } from '@/lib/kv'
import { getLead, saveLead } from '@/lib/repos'
import { saveWorkspaceSchedule } from '@/lib/repos/schedule-repo'
import { getScheduledSend, saveScheduledSend } from '@/lib/repos/send-repo'
import { updateScheduledSend } from '@/lib/schedule/edit-send'
import type { Lead } from '@/lib/schemas'

function lead(): Lead {
  return {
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
    currentDraft: 'Old draft body here.',
    leadApproval: 'approved',
    messages: [],
    notes: [],
    autoReply: {
      scheduledAt: '2026-10-13T08:00:00.000Z',
      draft: 'Old draft body here.',
    },
  }
}

describe('updateScheduledSend', () => {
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
    await saveScheduledSend({
      id: 'snd_1',
      workspaceId: 'ws_1',
      listenerId: 'lsn_1',
      leadId: 'lead_1',
      channel: 'whatsapp',
      kind: 'direct',
      purpose: 'manual',
      to: '2348109200959',
      body: 'Old draft body here.',
      status: 'queued',
      notBefore: '2026-10-13T08:00:00.000Z',
      createdAt: '2026-10-12T08:00:00.000Z',
    })
  })

  afterEach(() => {
    resetKvForTests()
    resetEnvCache()
  })

  it('updates body and syncs lead autoReply draft', async () => {
    const result = await updateScheduledSend({
      workspaceId: 'ws_1',
      sendId: 'snd_1',
      listenerId: 'lsn_1',
      body: 'Updated reply about Abuja fleets.',
      reason: 'operator edit',
    })
    expect(result.ok).toBe(true)
    expect((await getScheduledSend('snd_1'))?.body).toBe('Updated reply about Abuja fleets.')
    const next = await getLead('lead_1')
    expect(next?.currentDraft).toBe('Updated reply about Abuja fleets.')
    expect(next?.autoReply?.draft).toBe('Updated reply about Abuja fleets.')
  })

  it('reschedules with urgency and syncs ETA', async () => {
    const result = await updateScheduledSend({
      workspaceId: 'ws_1',
      sendId: 'snd_1',
      urgency: 'immediate',
      reason: 'hot lead — send sooner',
    })
    expect(result.ok).toBe(true)
    expect(result.send?.notBefore).toBeTruthy()
    expect((await getLead('lead_1'))?.autoReply?.scheduledAt).toBe(result.send?.notBefore)
  })

  it('rejects edits on another listener', async () => {
    const result = await updateScheduledSend({
      workspaceId: 'ws_1',
      sendId: 'snd_1',
      listenerId: 'lsn_other',
      body: 'Nope.',
      reason: 'wrong listener',
    })
    expect(result.ok).toBe(false)
  })
})

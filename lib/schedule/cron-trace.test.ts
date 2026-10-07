import { describe, expect, it } from 'vitest'
import {
  explainCronAuthDecision,
  explainDeliverDecision,
  explainDueScanDecision,
  explainQuietSkip,
} from '@/lib/schedule/cron-trace'

describe('cron decision statements', () => {
  it('explains auth outcomes in plain language', () => {
    expect(
      explainCronAuthDecision({
        secretConfigured: true,
        authorized: true,
        hasAuthHeader: true,
      }),
    ).toMatch(/PASSED/i)
    expect(
      explainCronAuthDecision({
        secretConfigured: true,
        authorized: false,
        hasAuthHeader: false,
      }),
    ).toMatch(/FAILED/i)
    expect(
      explainCronAuthDecision({
        secretConfigured: false,
        authorized: true,
        hasAuthHeader: false,
      }),
    ).toMatch(/CRON_SECRET is unset/i)
  })

  it('explains skipping workflow-owned due sends', () => {
    const statement = explainDueScanDecision({
      dueTotal: 3,
      orphans: 1,
      skippedWithWorkflow: 2,
      limit: 50,
    })
    expect(statement).toMatch(/SKIPPED/i)
    expect(statement).toMatch(/Workflow/i)
  })

  it('explains cancel because lead already replied', () => {
    const statement = explainDeliverDecision(
      {
        id: 'snd_1',
        leadId: 'lead_1',
        purpose: 'follow-up',
        channel: 'whatsapp',
        to: '+1555',
        notBefore: '2026-01-01T00:00:00.000Z',
      },
      { status: 'cancelled', sendId: 'snd_1', reason: 'lead_replied' },
    )
    expect(statement).toMatch(/CANCELLED/i)
    expect(statement).toMatch(/already replied/i)
  })

  it('explains quiet skip when pending outbound exists', () => {
    expect(
      explainQuietSkip('pending_outbound', {
        leadId: 'lead_1',
        workspaceId: 'ws_1',
      }),
    ).toMatch(/already exists/i)
  })
})

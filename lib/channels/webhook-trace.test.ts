import { describe, expect, it } from 'vitest'
import {
  explainIgnoreReason,
  explainIngestDecision,
  explainParseDecision,
  explainSignatureDecision,
} from '@/lib/channels/webhook-trace'

describe('webhook decision statements', () => {
  it('explains signature outcomes in plain language', () => {
    expect(explainSignatureDecision(true, true)).toMatch(/PASSED/i)
    expect(explainSignatureDecision(false, false)).toMatch(/FAILED/i)
  })

  it('explains why a group event with fromMe is skipped', () => {
    const statement = explainIgnoreReason(
      { event: 'messages-group.received', data: { fromMe: true } },
      'from_me',
    )
    expect(statement).toMatch(/fromMe/i)
    expect(statement).toMatch(/SKIPPED/i)
  })

  it('explains a successful inbound parse', () => {
    const { statement, reason } = explainParseDecision(
      { event: 'messages-group.received' },
      {
        kind: 'inbound',
        message: {
          externalId: 'wamid.1',
          groupId: '120363@g.us',
          senderId: '234801',
          senderName: 'Ada',
          text: 'Need a TMS',
          sentAt: new Date().toISOString(),
          isDirect: false,
        },
      },
    )
    expect(reason).toBe('parsed_inbound')
    expect(statement).toMatch(/Proceeding to ingest/i)
    expect(statement).toMatch(/Ada/)
  })

  it('explains ingest skip when no active listener', () => {
    expect(
      explainIngestDecision({
        accepted: false,
        ignored: true,
        reason: 'no_active_listener',
      }),
    ).toMatch(/no active/i)
  })
})

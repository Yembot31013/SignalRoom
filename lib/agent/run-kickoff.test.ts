import { describe, expect, it } from 'vitest'
import { conversationNeedsKickoffReply } from '@/lib/agent/run-kickoff'

describe('conversationNeedsKickoffReply', () => {
  it('is true only for a lone kickoff user brief', () => {
    expect(
      conversationNeedsKickoffReply([
        { id: 'kickoff_lsn_1', role: 'user', parts: [{ type: 'text', text: 'hi' }] },
      ]),
    ).toBe(true)
    expect(
      conversationNeedsKickoffReply([
        { id: 'kickoff_lsn_1', role: 'user', parts: [{ type: 'text', text: 'hi' }] },
        { id: 'asst_1', role: 'assistant', parts: [{ type: 'text', text: 'ok' }] },
      ]),
    ).toBe(false)
    expect(conversationNeedsKickoffReply([])).toBe(false)
    expect(
      conversationNeedsKickoffReply([
        { id: 'msg_1', role: 'user', parts: [{ type: 'text', text: 'manual' }] },
      ]),
    ).toBe(false)
  })
})

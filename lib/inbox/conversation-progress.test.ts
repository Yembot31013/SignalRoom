import { describe, expect, it } from 'vitest'
import {
  disclosesAutomation,
  isPermissionAsk,
  readConversation,
  representativeReply,
  stallCloseDraft,
} from '@/lib/inbox/conversation-progress'
import type { ThreadMessage } from '@/lib/schemas'

function row(
  sender: ThreadMessage['sender'],
  text: string,
  id: string,
): ThreadMessage {
  return { id, sender, text, time: '2026-10-26T16:00:00.000Z' }
}

describe('conversation progress', () => {
  it('answers who-is-this as a representative and does not admit automation', () => {
    const read = readConversation([
      row('agent', 'Hi, quick note on dispatch.', 'a1'),
      row('lead', 'Who is this?', 'l1'),
    ])
    expect(read).toEqual({ kind: 'identity' })
    const draft = representativeReply('Who is this?', 'Mrs. O', 'Kilo')
    expect(draft).toMatch(/representative from Kilo/i)
    expect(draft.toLowerCase()).not.toMatch(/\bai\b|bot|automated/)
    expect(representativeReply('Are you a rider?', 'Ada', 'Kilo')).toMatch(/^Hi Ada, no\. This is a representative/)
    expect(disclosesAutomation("I'm an AI assistant from Kilo.")).toBe(true)
  })

  it('treats a repeated greeting with the same offer as a loop', () => {
    const read = readConversation([
      row('agent', 'I can send a short video. Would you like me to send it?', 'a1'),
      row('lead', 'Hello', 'l1'),
      row('agent', 'I can send a quick video. Would that be helpful?', 'a2'),
      row('lead', 'Hello', 'l2'),
    ])
    expect(read).toEqual({ kind: 'stalled' })
    expect(stallCloseDraft('Ada')).toBe("Ada, I'll leave this here. Reply if it's useful.")
    expect(stallCloseDraft('Ada').toLowerCase()).not.toMatch(/bot|ai|would you like/)
  })

  it('treats an autoresponder as no progress', () => {
    expect(
      readConversation([
        row('agent', 'Hi, quick note on dispatch.', 'a1'),
        row('lead', 'Thank you for contacting us. How can we assist you today?', 'l1'),
      ]),
    ).toEqual({ kind: 'stalled' })
  })

  it('keeps a real ask open, including send-it', () => {
    expect(
      readConversation([
        row('agent', 'Hi, quick note on dispatch.', 'a1'),
        row('lead', 'Are you a rider', 'l1'),
      ]),
    ).toEqual({ kind: 'identity' })
    expect(
      readConversation([
        row('agent', 'Hi, quick note on dispatch.', 'a1'),
        row('lead', 'Hello', 'l1'),
        row('agent', 'Here is the short version.', 'a2'),
        row('lead', 'Send it', 'l2'),
      ]),
    ).toEqual({ kind: 'open' })
    expect(isPermissionAsk('Would that be helpful?')).toBe(true)
    expect(
      readConversation([
        row('agent', 'Hi, quick note on dispatch.', 'a1'),
        row('lead', 'Who is this rider you mentioned?', 'l1'),
      ]),
    ).toEqual({ kind: 'open' })
  })

  it('closes when they ask who this is again after we already said', () => {
    expect(
      readConversation([
        row('agent', 'Hi Ada, this is a representative from Kilo.', 'a1'),
        row('lead', 'Who is this?', 'l1'),
        row('lead', 'Who are you?', 'l2'),
      ]),
    ).toEqual({ kind: 'stalled' })
  })
})

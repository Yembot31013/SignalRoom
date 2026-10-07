import { describe, expect, it } from 'vitest'
import {
  enqueueInterrupt,
  formatQueuedUserText,
  splitUserMessageContent,
  takeNextInterrupt,
} from '@/lib/agent/interrupt-queue'

describe('interrupt queue', () => {
  it('parks turns and flushes oldest first', () => {
    let queue = enqueueInterrupt([], { text: 'first', artifacts: [] })
    queue = enqueueInterrupt(queue, {
      text: 'second',
      artifacts: [{ id: 'art_1', name: 'chat.txt' }],
    })
    expect(queue).toHaveLength(2)
    const first = takeNextInterrupt(queue)
    expect(first.next?.text).toBe('first')
    const second = takeNextInterrupt(first.rest)
    expect(second.next?.artifacts).toEqual([{ id: 'art_1', name: 'chat.txt' }])
    expect(second.rest).toHaveLength(0)
  })

  it('formats artifact markers for the agent and splits them for UI', () => {
    const formatted = formatQueuedUserText({
      text: 'Use this export',
      artifacts: [
        { id: 'art_1', name: 'WhatsApp Chat.txt' },
        { id: 'art_2', name: 'notes.md' },
      ],
    })
    expect(formatted).toContain('<<<artifact id="art_1"')
    const split = splitUserMessageContent(formatted)
    expect(split.body).toBe('Use this export')
    expect(split.artifacts).toEqual([
      { id: 'art_1', name: 'WhatsApp Chat.txt' },
      { id: 'art_2', name: 'notes.md' },
    ])
  })

  it('parses legacy attached-artifact lines', () => {
    const split = splitUserMessageContent(
      'hello\n\n[Attached artifact: art_35bwcpok1ld6]',
    )
    expect(split.body).toBe('hello')
    expect(split.artifacts[0]?.id).toBe('art_35bwcpok1ld6')
  })
})

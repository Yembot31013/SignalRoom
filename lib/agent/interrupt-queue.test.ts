import { describe, expect, it } from 'vitest'
import {
  enqueueInterrupt,
  formatQueuedUserText,
  takeNextInterrupt,
} from '@/lib/agent/interrupt-queue'

describe('interrupt queue', () => {
  it('parks turns and flushes oldest first', () => {
    let queue = enqueueInterrupt([], { text: 'first', artifactIds: [] })
    queue = enqueueInterrupt(queue, { text: 'second', artifactIds: ['art_1'] })
    expect(queue).toHaveLength(2)
    const first = takeNextInterrupt(queue)
    expect(first.next?.text).toBe('first')
    const second = takeNextInterrupt(first.rest)
    expect(second.next?.artifactIds).toEqual(['art_1'])
    expect(second.rest).toHaveLength(0)
  })

  it('formats queued text with artifact ids', () => {
    expect(
      formatQueuedUserText({
        text: 'Use this export',
        artifactIds: ['art_1', 'art_2'],
      }),
    ).toContain('art_1')
  })
})

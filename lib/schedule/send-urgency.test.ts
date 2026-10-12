import { describe, expect, it } from 'vitest'
import { classifyReplyUrgency, urgencyForPurpose } from '@/lib/schedule/send-urgency'
import type { Lead } from '@/lib/schemas'

function lead(partial: Partial<Lead> & Pick<Lead, 'threadLabel'>): Pick<
  Lead,
  'threadLabel' | 'flaggedAsHot' | 'messages' | 'preview'
> {
  return {
    flaggedAsHot: false,
    preview: '',
    messages: [],
    ...partial,
  }
}

describe('classifyReplyUrgency', () => {
  it('marks Hot / Demo Booked as immediate', () => {
    expect(classifyReplyUrgency(lead({ threadLabel: 'Hot', flaggedAsHot: true }))).toBe(
      'immediate',
    )
    expect(classifyReplyUrgency(lead({ threadLabel: 'Demo Booked' }))).toBe('immediate')
  })

  it('marks Interested and buying language as high', () => {
    expect(classifyReplyUrgency(lead({ threadLabel: 'Interested' }))).toBe('high')
    expect(
      classifyReplyUrgency(
        lead({
          threadLabel: 'Needs reply',
          messages: [
            {
              id: '1',
              sender: 'lead',
              text: 'Share more on pricing please',
              time: '2026-10-12T10:00:00.000Z',
            },
          ],
        }),
      ),
    ).toBe('high')
  })

  it('marks OOO and soft acks softer', () => {
    expect(classifyReplyUrgency(lead({ threadLabel: 'Out of office' }))).toBe('low')
    expect(
      classifyReplyUrgency(
        lead({
          threadLabel: 'Needs reply',
          messages: [
            {
              id: '1',
              sender: 'lead',
              text: 'thanks',
              time: '2026-10-12T10:00:00.000Z',
            },
          ],
        }),
      ),
    ).toBe('normal')
  })
})

describe('urgencyForPurpose', () => {
  it('maps purpose defaults', () => {
    expect(urgencyForPurpose('follow-up')).toBe('low')
    expect(urgencyForPurpose('first-dm')).toBe('normal')
    expect(urgencyForPurpose('manual')).toBe('high')
  })
})

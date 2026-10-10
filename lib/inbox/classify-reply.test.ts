import { describe, expect, it } from 'vitest'
import {
  classifyLeadReply,
  resolveThreadLabelAfterInbound,
  resolveThreadLabelAfterOutbound,
} from '@/lib/inbox/classify-reply'

describe('classifyLeadReply', () => {
  it('flags interest as hot', () => {
    expect(classifyLeadReply('Yes, interested. Kindly share more details.')).toBe('hot')
    expect(classifyLeadReply('Sounds interesting — what are the financial implications?')).toBe(
      'hot',
    )
    expect(classifyLeadReply('Pls share your ideas')).toBe('hot')
  })

  it('flags out of office', () => {
    expect(classifyLeadReply('I am currently out of office and will return on Monday.')).toBe(
      'out_of_office',
    )
    expect(classifyLeadReply('On leave until next week.')).toBe('out_of_office')
  })

  it('flags clear declines', () => {
    expect(classifyLeadReply('Not interested, thanks.')).toBe('not_interested')
    expect(classifyLeadReply('No thank you')).toBe('not_interested')
    expect(classifyLeadReply('Please remove me from your list')).toBe('not_interested')
  })

  it('prefers interest over a leading no', () => {
    expect(classifyLeadReply('No, but tell me about pricing')).toBe('hot')
  })

  it('flags wrong-person / email-changed style replies', () => {
    expect(
      classifyLeadReply('I am no longer affiliated with that company. Please address this mail to Jane.'),
    ).toBe('email_changed')
  })

  it('leaves email-changed unlabeled so Needs reply applies', () => {
    expect(
      resolveThreadLabelAfterInbound({
        previousLabel: 'Sent',
        fallbackLabel: 'Needs reply',
        replyText: 'Wrong person — please contact Jane instead.',
      }).threadLabel,
    ).toBe('Needs reply')
  })

  it('keeps neutral short acknowledgements unlabeled', () => {
    expect(classifyLeadReply('Ok')).toBe('neutral')
    expect(classifyLeadReply('Got it')).toBe('neutral')
  })
})

describe('resolveThreadLabelAfterInbound', () => {
  it('maps hot replies to Hot and clears not-interested path', () => {
    const result = resolveThreadLabelAfterInbound({
      previousLabel: 'Sent',
      fallbackLabel: 'Needs reply',
      replyText: 'Interested — share more please',
    })
    expect(result.threadLabel).toBe('Hot')
    expect(result.flaggedAsHot).toBe(true)
  })

  it('maps OOO and not interested consistently', () => {
    expect(
      resolveThreadLabelAfterInbound({
        previousLabel: 'Got reply',
        fallbackLabel: 'Needs reply',
        replyText: 'Out of office until Friday',
      }).threadLabel,
    ).toBe('Out of office')
    expect(
      resolveThreadLabelAfterInbound({
        previousLabel: 'Needs reply',
        fallbackLabel: 'Needs reply',
        replyText: 'Not interested',
      }).threadLabel,
    ).toBe('Not interested')
  })

  it('protects Demo Booked and Reply scheduled', () => {
    expect(
      resolveThreadLabelAfterInbound({
        previousLabel: 'Demo Booked',
        fallbackLabel: 'Needs reply',
        replyText: 'Not interested',
      }).threadLabel,
    ).toBe('Demo Booked')
  })

  it('falls back to tab label when neutral', () => {
    expect(
      resolveThreadLabelAfterInbound({
        previousLabel: 'Sent',
        fallbackLabel: 'Needs reply',
        replyText: 'Ok thanks',
      }).threadLabel,
    ).toBe('Needs reply')
  })
})

describe('resolveThreadLabelAfterOutbound', () => {
  it('keeps Hot / OOO / Not interested after we reply', () => {
    expect(
      resolveThreadLabelAfterOutbound({ previousLabel: 'Hot', fallbackLabel: 'Got reply' }),
    ).toBe('Hot')
    expect(
      resolveThreadLabelAfterOutbound({
        previousLabel: 'Out of office',
        fallbackLabel: 'Got reply',
      }),
    ).toBe('Out of office')
  })

  it('updates Sent → Got reply when no sticky label', () => {
    expect(
      resolveThreadLabelAfterOutbound({ previousLabel: 'Sent', fallbackLabel: 'Got reply' }),
    ).toBe('Got reply')
  })
})

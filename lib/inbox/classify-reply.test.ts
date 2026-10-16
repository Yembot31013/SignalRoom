import { describe, expect, it } from 'vitest'
import {
  classifyLeadReply,
  resolveThreadLabelAfterInbound,
  resolveThreadLabelAfterOutbound,
} from '@/lib/inbox/classify-reply'
import { displayThreadLabel } from '@/lib/inbox/thread-labels'

describe('classifyLeadReply', () => {
  it('flags interest as hot', () => {
    expect(classifyLeadReply('Yes, interested. Kindly share more details.')).toBe('hot')
    expect(classifyLeadReply('Sounds interesting — what are the financial implications?')).toBe(
      'hot',
    )
    expect(classifyLeadReply('Pls share your ideas')).toBe('hot')
    expect(classifyLeadReply('Yes tell me more about the dispatch tool')).toBe('hot')
  })

  it('flags softer affirmatives as interested', () => {
    expect(classifyLeadReply("Yes, we're into logistics")).toBe('interested')
    expect(classifyLeadReply('Sounds good')).toBe('interested')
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

  it('flags wrong-person / wrong-number style replies', () => {
    expect(
      classifyLeadReply(
        'I am no longer affiliated with that company. Please address this mail to Jane.',
      ),
    ).toBe('wrong_number')
    expect(classifyLeadReply('Wrong number')).toBe('wrong_number')
  })

  it('maps wrong-number to the Wrong number label', () => {
    expect(
      resolveThreadLabelAfterInbound({
        previousLabel: 'Sent',
        fallbackLabel: 'Needs reply',
        replyText: 'Wrong person — please contact Jane instead.',
      }).threadLabel,
    ).toBe('Wrong number')
  })

  it('leaves neutral short acknowledgements unlabeled', () => {
    expect(classifyLeadReply('Ok')).toBe('neutral')
    expect(classifyLeadReply('Got it')).toBe('neutral')
  })
})

describe('resolveThreadLabelAfterInbound', () => {
  it('maps hot replies to Hot', () => {
    const result = resolveThreadLabelAfterInbound({
      previousLabel: 'Sent',
      fallbackLabel: 'Needs reply',
      replyText: 'Interested — share more please',
    })
    expect(result.threadLabel).toBe('Hot')
    expect(result.flaggedAsHot).toBe(true)
  })

  it('keeps Hot sticky on a neutral follow-up (lane still comes from inboxStatus)', () => {
    const result = resolveThreadLabelAfterInbound({
      previousLabel: 'Hot',
      fallbackLabel: 'Needs reply',
      replyText: 'Ok',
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

  it('lets Hot / Not interested override Reply scheduled', () => {
    expect(
      resolveThreadLabelAfterInbound({
        previousLabel: 'Reply scheduled',
        fallbackLabel: 'Needs reply',
        replyText: 'Interested — share more please',
      }).threadLabel,
    ).toBe('Hot')
    expect(
      resolveThreadLabelAfterInbound({
        previousLabel: 'Reply scheduled',
        fallbackLabel: 'Needs reply',
        replyText: 'Not interested, thanks',
      }).threadLabel,
    ).toBe('Not interested')
  })

  it('keeps Demo Booked protected', () => {
    expect(
      resolveThreadLabelAfterInbound({
        previousLabel: 'Demo Booked',
        fallbackLabel: 'Needs reply',
        replyText: 'Not interested',
      }).threadLabel,
    ).toBe('Demo Booked')
  })
})

describe('resolveThreadLabelAfterOutbound', () => {
  it('keeps semantic labels sticky after we send', () => {
    expect(
      resolveThreadLabelAfterOutbound({
        previousLabel: 'Hot',
        fallbackLabel: 'Got reply',
      }),
    ).toBe('Hot')
    expect(
      resolveThreadLabelAfterOutbound({
        previousLabel: 'Interested',
        fallbackLabel: 'Sent',
      }),
    ).toBe('Interested')
  })

  it('clears Reply scheduled / Send failed once outbound lands', () => {
    expect(
      resolveThreadLabelAfterOutbound({
        previousLabel: 'Reply scheduled',
        fallbackLabel: 'Sent',
      }),
    ).toBe('Sent')
    expect(
      resolveThreadLabelAfterOutbound({
        previousLabel: 'Send failed',
        fallbackLabel: 'Sent',
      }),
    ).toBe('Sent')
  })
})

describe('displayThreadLabel', () => {
  it('prefers semantic label over pipeline lane', () => {
    expect(
      displayThreadLabel({
        threadLabel: 'Hot',
        inboxStatus: 'needs-reply',
      }),
    ).toBe('Hot')
  })

  it('falls back to inboxStatus-derived lane when no semantic label', () => {
    expect(
      displayThreadLabel({
        threadLabel: 'Needs reply',
        inboxStatus: 'got-reply',
      }),
    ).toBe('Got reply')
    expect(
      displayThreadLabel({
        threadLabel: 'Sent',
        inboxStatus: 'needs-reply',
      }),
    ).toBe('Needs reply')
  })
})

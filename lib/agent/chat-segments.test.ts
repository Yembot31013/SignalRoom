import { describe, expect, it } from 'vitest'
import { splitChatSegments } from '@/lib/agent/chat-segments'

describe('splitChatSegments', () => {
  it('keeps plain prose as one segment', () => {
    expect(splitChatSegments('Hello **world**')).toEqual([
      { type: 'prose', text: 'Hello **world**' },
    ])
  })

  it('extracts canonical ```dm fences', () => {
    const segments = splitChatSegments(
      ['Strong lead.', '```dm', 'Saw your posts about Ibeju-Lekki jobs.', '', 'Biggest headache?', '```', 'Propose?'].join(
        '\n',
      ),
    )
    expect(segments).toEqual([
      { type: 'prose', text: 'Strong lead.' },
      {
        type: 'draft',
        label: 'Draft message',
        text: 'Saw your posts about Ibeju-Lekki jobs.\n\nBiggest headache?',
      },
      { type: 'prose', text: 'Propose?' },
    ])
  })

  it('extracts triple-quote drafts', () => {
    const segments = splitChatSegments(
      ['Draft:', '"""', 'Hi from Kilo.', '', 'Curious?', '"""', 'Approve?'].join('\n'),
    )
    expect(segments[1]).toMatchObject({
      type: 'draft',
      text: 'Hi from Kilo.\n\nCurious?',
    })
  })

  it('extracts ... delimited drafts', () => {
    const segments = splitChatSegments(
      [
        'I drafted this:',
        '...',
        'Hi there from Kilo!',
        '',
        'Curious how we help?',
        '...',
        'Want me to propose?',
      ].join('\n'),
    )
    expect(segments).toEqual([
      { type: 'prose', text: 'I drafted this:' },
      {
        type: 'draft',
        label: 'Draft message',
        text: 'Hi there from Kilo!\n\nCurious how we help?',
      },
      { type: 'prose', text: 'Want me to propose?' },
    ])
  })

  it('extracts plain “here\'s a draft” blocks without fences', () => {
    const segments = splitChatSegments(
      [
        "They're high-intent.",
        "Here's a draft for them:",
        '',
        'Saw your posts about Ibeju-Lekki jobs and moving goods around Lagos.',
        '',
        'For businesses like yours handling regular deliveries, Kilo helps.',
        '',
        "What's the biggest headache you face with your current delivery operations?",
        '',
        'Would you like me to propose this as a lead?',
      ].join('\n'),
    )
    expect(segments[0]).toEqual({ type: 'prose', text: "They're high-intent." })
    expect(segments[1]?.type).toBe('draft')
    expect(segments[1]).toMatchObject({
      type: 'draft',
      text: expect.stringContaining('Saw your posts about Ibeju-Lekki'),
    })
    expect((segments[1] as { text: string }).text).toContain('biggest headache')
    expect(segments[2]).toEqual({
      type: 'prose',
      text: 'Would you like me to propose this as a lead?',
    })
  })

  it('does not turn Mind-update status lines into draft cards', () => {
    const segments = splitChatSegments(
      [
        'I will now correct the AI Mind thought and proposed draft for mem_a5bpv3gnmdvo.',
        '```dm',
        '**Updating mem_a5bpv3gnmdvo (2349134160589 - Shipper)**',
        '```',
        '```dm',
        "Alright, I've updated the **AI Mind thought and proposed drafts**. Their new drafts focus on referrals.",
        '```',
      ].join('\n'),
    )
    expect(segments.every((s) => s.type !== 'draft')).toBe(true)
    expect(segments.some((s) => s.type === 'prose' && s.text.includes('Updating mem_'))).toBe(true)
    expect(segments.some((s) => s.type === 'prose' && s.text.includes("Alright, I've updated"))).toBe(
      true,
    )
  })

  it('does not turn follow-up review narration into draft cards', () => {
    const segments = splitChatSegments(
      [
        'Okay, next thread.',
        '```dm',
        '### Reviewing Follow-up for **2349134160589**',
        '',
        "Now, for '2349134160589' ('lead_w8u8smlbhnl6'), who is a **shipper** (with a referral strategy).",
        '```',
        'This one needs a softer bump.',
      ].join('\n'),
    )
    expect(segments.every((s) => s.type !== 'draft')).toBe(true)
    expect(
      segments.some(
        (s) => s.type === 'prose' && s.text.includes('### Reviewing Follow-up for **2349134160589**'),
      ),
    ).toBe(true)
    expect(segments.some((s) => s.type === 'prose' && s.text.includes('softer bump'))).toBe(true)
  })

  it('does not treat narrative “proposed draft” as a draft intro', () => {
    const segments = splitChatSegments(
      [
        'I will now correct the AI Mind thought and proposed draft for both members.',
        '',
        'Their angles were pitching software.',
      ].join('\n'),
    )
    expect(segments).toEqual([
      {
        type: 'prose',
        text: [
          'I will now correct the AI Mind thought and proposed draft for both members.',
          '',
          'Their angles were pitching software.',
        ].join('\n'),
      },
    ])
  })

  it('keeps bare ``` fences as code, not draft cards', () => {
    const segments = splitChatSegments(['```', 'some notes', '```'].join('\n'))
    expect(segments).toEqual([{ type: 'code', text: 'some notes', lang: undefined }])
  })
})

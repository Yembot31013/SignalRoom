import { describe, expect, it } from 'vitest'
import {
  isWaSendableHandle,
  resolveWaSendableHandle,
  waSendableHandle,
} from '@/lib/channels/sendable-handle'

describe('waSendableHandle', () => {
  it('accepts real WhatsApp phones and strips export/JID wrappers', () => {
    expect(waSendableHandle('2349152696470')).toBe('2349152696470')
    expect(waSendableHandle('+234 915 269 6470')).toBe('2349152696470')
    expect(waSendableHandle('export:2349152696470')).toBe('2349152696470')
    expect(waSendableHandle('2349152696470@s.whatsapp.net')).toBe('2349152696470')
    expect(waSendableHandle('14155552671')).toBe('14155552671')
  })

  it('rejects archive name-only handles that Wassender cannot DM', () => {
    expect(waSendableHandle('export:bya beauty concept')).toBeNull()
    expect(waSendableHandle('Bya Beauty Concept')).toBeNull()
    expect(isWaSendableHandle('export:bya beauty concept')).toBe(false)
  })

  it('rejects LID-like / non-E.164 digit strings (Mrs.O-class junk)', () => {
    expect(waSendableHandle('19383003619447')).toBeNull()
    expect(waSendableHandle('84212128432185')).toBeNull()
    expect(waSendableHandle('84212128432185@lid')).toBeNull()
    expect(waSendableHandle('124210756243605')).toBeNull()
    expect(isWaSendableHandle('19383003619447')).toBe(false)
  })

  it('still accepts a real NANP territory number', () => {
    expect(waSendableHandle('12425551234')).toBe('12425551234')
  })
})

describe('resolveWaSendableHandle', () => {
  it('recovers a Nigerian mobile from post body when handle is junk', () => {
    expect(
      resolveWaSendableHandle({
        handle: '19383003619447',
        texts: [
          'Experienced Dispatch Rider needed. Call or WhatsApp: 08012345678',
        ],
      }),
    ).toBe('2348012345678')
  })

  it('returns null when neither handle nor text yields a sendable number', () => {
    expect(
      resolveWaSendableHandle({
        handle: '19383003619447',
        texts: ['Please refer if you know anyone, God Bless You Call or WhatsApp: 080'],
      }),
    ).toBeNull()
  })
})

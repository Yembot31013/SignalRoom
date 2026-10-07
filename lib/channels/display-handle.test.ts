import { describe, expect, it } from 'vitest'
import { displayHandle, memberDisplayName } from '@/lib/channels/display-handle'

describe('displayHandle', () => {
  it('strips WhatsApp JID suffixes', () => {
    expect(displayHandle('2348137876281@s.whatsapp.net')).toBe('2348137876281')
  })

  it('prefers a real name over a jid-looking name', () => {
    expect(memberDisplayName('Ada', '2348@s.whatsapp.net')).toBe('Ada')
    expect(memberDisplayName('2348@s.whatsapp.net', '2348@s.whatsapp.net')).toBe('2348')
  })
})

import { describe, expect, it } from 'vitest'
import {
  displayHandle,
  looksLikePhoneLabel,
  memberDisplayName,
  preferHumanDisplayName,
} from '@/lib/channels/display-handle'

describe('displayHandle', () => {
  it('strips WhatsApp JID suffixes', () => {
    expect(displayHandle('2348137876281@s.whatsapp.net')).toBe('2348137876281')
  })

  it('prefers a real name over a jid-looking name', () => {
    expect(memberDisplayName('Ada', '2348@s.whatsapp.net')).toBe('Ada')
    expect(memberDisplayName('2348@s.whatsapp.net', '2348@s.whatsapp.net')).toBe('2348')
  })

  it('upgrades phone labels to human push names', () => {
    expect(looksLikePhoneLabel('2349097679797')).toBe(true)
    expect(looksLikePhoneLabel('ADL Express')).toBe(false)
    expect(preferHumanDisplayName('2349097679797', 'ADL Express - A')).toBe('ADL Express - A')
    expect(preferHumanDisplayName('ADL Express', '2349097679797')).toBe('ADL Express')
  })
})

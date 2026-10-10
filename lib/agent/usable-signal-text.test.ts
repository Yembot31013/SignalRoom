import { describe, expect, it } from 'vitest'
import {
  isMediaPlaceholderText,
  toChatPunctuation,
  usableSignalText,
} from '@/lib/agent/usable-signal-text'

describe('usableSignalText', () => {
  it('rejects WhatsApp export media stubs', () => {
    expect(isMediaPlaceholderText('<Media omitted>')).toBe(true)
    expect(isMediaPlaceholderText('image omitted')).toBe(true)
    expect(usableSignalText('<Media omitted>', 'your note')).toBe('your note')
  })

  it('keeps real speech', () => {
    expect(usableSignalText('Where are my Abuja people')).toContain('Abuja')
  })

  it('strips em dashes for chat-native copy', () => {
    expect(toChatPunctuation('day to day — if useful')).toBe('day to day, if useful')
    expect(toChatPunctuation('day to day -- if useful')).toBe('day to day, if useful')
  })
})

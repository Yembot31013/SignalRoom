import { describe, expect, it } from 'vitest'
import { isWaSendableHandle, waSendableHandle } from '@/lib/channels/sendable-handle'

describe('waSendableHandle', () => {
  it('accepts real WhatsApp phones and strips export/JID wrappers', () => {
    expect(waSendableHandle('2349152696470')).toBe('2349152696470')
    expect(waSendableHandle('+234 915 269 6470')).toBe('2349152696470')
    expect(waSendableHandle('export:2349152696470')).toBe('2349152696470')
    expect(waSendableHandle('2349152696470@s.whatsapp.net')).toBe('2349152696470')
  })

  it('rejects archive name-only handles that Wassender cannot DM', () => {
    expect(waSendableHandle('export:bya beauty concept')).toBeNull()
    expect(waSendableHandle('Bya Beauty Concept')).toBeNull()
    expect(isWaSendableHandle('export:bya beauty concept')).toBe(false)
  })
})

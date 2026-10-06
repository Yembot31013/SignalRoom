import { describe, expect, it } from 'vitest'
import { parseWassenderWebhook, secretsMatch } from '@/lib/channels/wassender-parse'

describe('wassender webhook parse', () => {
  it('reads a group message from flattened payloads', () => {
    const parsed = parseWassenderWebhook({
      event: 'messages.received',
      data: {
        id: 'wamid.1',
        messageBody: 'Need dispatch software in Lagos',
        from: '2348012345678',
        pushName: 'Ada',
        isGroup: true,
        groupJid: '120363@g.us',
        timestamp: 1710000000,
      },
    })
    expect(parsed?.groupId).toBe('120363@g.us')
    expect(parsed?.senderName).toBe('Ada')
    expect(parsed?.text).toContain('dispatch')
    expect(parsed?.isDirect).toBe(false)
  })

  it('reads Baileys-shaped group messages', () => {
    const parsed = parseWassenderWebhook({
      event: 'messages.upsert',
      data: {
        key: {
          id: 'ABC',
          remoteJid: '120363@g.us',
          participant: '2348012345678@s.whatsapp.net',
          fromMe: false,
        },
        pushName: 'Kemi',
        message: { conversation: 'Who handles rider payouts?' },
      },
    })
    expect(parsed?.externalId).toBe('ABC')
    expect(parsed?.senderId).toContain('2348012345678')
    expect(parsed?.text).toContain('rider')
  })

  it('ignores status-only events', () => {
    expect(parseWassenderWebhook({ event: 'session.status', data: { status: 'connected' } })).toBeNull()
  })

  it('compares webhook secrets in constant time', () => {
    expect(secretsMatch('abc', 'abc')).toBe(true)
    expect(secretsMatch('abc', 'abd')).toBe(false)
    expect(secretsMatch('', 'abc')).toBe(false)
  })
})

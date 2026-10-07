import { describe, expect, it } from 'vitest'
import {
  diagnoseWassenderIgnore,
  parseWassenderWebhook,
  secretsMatch,
} from '@/lib/channels/wassender-parse'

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
    expect(parsed?.kind).toBe('inbound')
    if (parsed?.kind !== 'inbound') return
    expect(parsed.message.groupId).toBe('120363@g.us')
    expect(parsed.message.senderName).toBe('Ada')
    expect(parsed.message.text).toContain('dispatch')
    expect(parsed.message.isDirect).toBe(false)
  })

  it('treats messages-group.received as group traffic', () => {
    const parsed = parseWassenderWebhook({
      event: 'messages-group.received',
      data: {
        id: 'wamid.g',
        messageBody: 'Anyone using a TMS?',
        from: '2348099990000',
        remoteJid: '120363@g.us',
      },
    })
    expect(parsed?.kind).toBe('inbound')
    if (parsed?.kind !== 'inbound') return
    expect(parsed.message.isDirect).toBe(false)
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
    expect(parsed?.kind).toBe('inbound')
    if (parsed?.kind !== 'inbound') return
    expect(parsed.message.externalId).toBe('ABC')
    expect(parsed.message.senderId).toContain('2348012345678')
    expect(parsed.message.text).toContain('rider')
  })

  it('parses message.sent and messages.delete', () => {
    expect(
      parseWassenderWebhook({
        event: 'message.sent',
        data: { id: 'out.1', to: '2348012345678@s.whatsapp.net', timestamp: 1710000000 },
      }),
    ).toMatchObject({ kind: 'sent', externalId: 'out.1', to: '2348012345678' })
    expect(
      parseWassenderWebhook({
        event: 'messages.delete',
        data: { key: { id: 'wamid.1' } },
      }),
    ).toEqual({ kind: 'deleted', externalId: 'wamid.1' })
  })

  it('parses delivery receipts', () => {
    expect(
      parseWassenderWebhook({
        event: 'message-receipt.update',
        data: { id: 'out.1', status: 'read' },
      }),
    ).toEqual({ kind: 'receipt', externalId: 'out.1', status: 'read' })
  })

  it('ignores status-only events', () => {
    expect(parseWassenderWebhook({ event: 'session.status', data: { status: 'connected' } })).toBeNull()
  })

  it('reads media captions on group events', () => {
    const parsed = parseWassenderWebhook({
      event: 'messages-group.received',
      data: {
        id: 'wamid.img',
        from: '2348012345678',
        remoteJid: '120363@g.us',
        message: { imageMessage: { caption: 'Fleet delay again' } },
      },
    })
    expect(parsed?.kind).toBe('inbound')
    if (parsed?.kind !== 'inbound') return
    expect(parsed.message.text).toBe('Fleet delay again')
  })

  it('explains ignore reasons for empty or from-me payloads', () => {
    expect(
      diagnoseWassenderIgnore({
        event: 'messages-group.received',
        data: { id: '1', fromMe: true, messageBody: 'hi', remoteJid: '120363@g.us' },
      }),
    ).toBe('from_me')
    expect(
      diagnoseWassenderIgnore({
        event: 'messages-group.received',
        data: { id: '2', from: '2348', remoteJid: '120363@g.us', message: { stickerMessage: {} } },
      }),
    ).toBe('sticker_no_text')
    expect(diagnoseWassenderIgnore({ event: 'session.status', data: {} })).toBe(
      'unhandled_event:session.status',
    )
  })

  it('compares webhook secrets in constant time', () => {
    expect(secretsMatch('abc', 'abc')).toBe(true)
    expect(secretsMatch('abc', 'abd')).toBe(false)
    expect(secretsMatch('', 'abc')).toBe(false)
  })
})

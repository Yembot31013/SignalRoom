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

  it('treats a fromMe revoke as a delete, including keys[] payloads', () => {
    expect(
      parseWassenderWebhook({
        event: 'messages.delete',
        data: {
          keys: [{ remoteJid: '2348012345678@s.whatsapp.net', fromMe: true, id: '3EB0OWN' }],
        },
      }),
    ).toMatchObject({ kind: 'deleted', externalId: '3EB0OWN' })

    expect(
      parseWassenderWebhook({
        event: 'messages.upsert',
        data: {
          key: { id: '3EB0REVOKE', fromMe: true, remoteJid: '2348012345678@s.whatsapp.net' },
          message: {
            protocolMessage: {
              type: 0,
              key: { id: '3EB0OWN', fromMe: true },
            },
          },
        },
      }),
    ).toMatchObject({ kind: 'deleted', externalId: '3EB0OWN' })
  })

  it('parses phone message.sent body and inbound swipe-to-reply quotes', () => {
    const sent = parseWassenderWebhook({
      event: 'message.sent',
      data: {
        key: { id: 'out.phone', fromMe: true, remoteJid: '2348012345678@s.whatsapp.net' },
        message: { conversation: 'Sent from my phone' },
        timestamp: 1710000000,
      },
    })
    expect(sent).toMatchObject({
      kind: 'sent',
      externalId: 'out.phone',
      to: '2348012345678',
      text: 'Sent from my phone',
    })

    const quoted = parseWassenderWebhook({
      event: 'messages-personal.received',
      data: {
        key: {
          id: 'in.quote',
          fromMe: false,
          remoteJid: '2348012345678@s.whatsapp.net',
        },
        message: {
          extendedTextMessage: {
            text: 'Yes please',
            contextInfo: {
              stanzaId: 'sys.out.1',
              quotedMessage: { conversation: 'Want the short clip?' },
            },
          },
        },
      },
    })
    expect(quoted?.kind).toBe('inbound')
    if (quoted?.kind !== 'inbound') return
    expect(quoted.message.text).toBe('Yes please')
    expect(quoted.message.replyToId).toBe('sys.out.1')
    expect(quoted.message.replyToText).toBe('Want the short clip?')
  })

  it('parses delivery receipts', () => {
    expect(
      parseWassenderWebhook({
        event: 'message-receipt.update',
        data: { id: 'out.1', status: 'read' },
      }),
    ).toMatchObject({ kind: 'receipt', externalId: 'out.1', status: 'read' })
  })

  it('maps messages.update status numbers (2/3/4) and prefers WA key.id over msgId', () => {
    const delivered = parseWassenderWebhook({
      event: 'messages.update',
      data: {
        remoteJid: '2348109200959@s.whatsapp.net',
        id: '3EB0A9F21CB4AA629381CA',
        msgId: 87626797,
        key: { id: '3EB0A9F21CB4AA629381CA', fromMe: true, remoteJid: '2348109200959@s.whatsapp.net' },
        status: 3,
      },
    })
    expect(delivered).toMatchObject({
      kind: 'receipt',
      externalId: '3EB0A9F21CB4AA629381CA',
      status: 'delivered',
    })
    if (delivered?.kind === 'receipt') {
      expect(delivered.alternateIds).toContain('87626797')
    }

    expect(
      parseWassenderWebhook({
        event: 'messages.update',
        data: {
          id: '3EB0A9F21CB4AA629381CA',
          msgId: 87626797,
          key: { id: '3EB0A9F21CB4AA629381CA', fromMe: true },
          status: 2,
        },
      }),
    ).toMatchObject({ kind: 'receipt', status: 'sent' })

    expect(
      parseWassenderWebhook({
        event: 'messages.update',
        data: {
          key: { id: '3EB0A9F21CB4AA629381CA', fromMe: true },
          status: 4,
        },
      }),
    ).toMatchObject({ kind: 'receipt', status: 'read' })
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

  /** Real Wasender shape that previously logged empty_text (Gidiswift Logistics reply). */
  const nestedPersonalReply = {
    sessionId: 'session-1',
    data: {
      messages: {
        key: {
          id: 'A5297E105CA7C7B1FBCF97B360E86616',
          fromMe: false,
          remoteJid: '84212128432185@lid',
          senderPn: '2348109200959@s.whatsapp.net',
          cleanedSenderPn: '2348109200959',
          senderLid: '84212128432185@lid',
          addressingMode: 'lid',
        },
        messageTimestamp: 1791794163,
        pushName: 'Gidiswift Logistics',
        broadcast: false,
        message: {
          conversation: "Yes, we're into logistics",
        },
        verifiedBizName: 'Gidiswift Logistics',
        messageBody: "Yes, we're into logistics",
        remoteJid: '84212128432185@lid',
        id: 'A5297E105CA7C7B1FBCF97B360E86616',
      },
    },
    timestamp: 1791794163597,
  }

  it.each(['messages-personal.received', 'messages.received', 'messages.upsert'] as const)(
    'unwraps nested data.messages for %s (phone over LID)',
    (event) => {
      const parsed = parseWassenderWebhook({ ...nestedPersonalReply, event })
      expect(parsed?.kind).toBe('inbound')
      if (parsed?.kind !== 'inbound') return
      expect(parsed.message.externalId).toBe('A5297E105CA7C7B1FBCF97B360E86616')
      expect(parsed.message.senderId).toBe('2348109200959')
      expect(parsed.message.senderName).toBe('Gidiswift Logistics')
      expect(parsed.message.text).toBe("Yes, we're into logistics")
      expect(parsed.message.isDirect).toBe(true)
      expect(parsed.message.senderAliases).toContain('84212128432185')
      expect(diagnoseWassenderIgnore({ ...nestedPersonalReply, event })).toBe('unparsed')
    },
  )

  it('unwraps nested data.messages for group traffic', () => {
    const parsed = parseWassenderWebhook({
      event: 'messages.upsert',
      data: {
        messages: {
          key: {
            id: 'GRP1',
            fromMe: false,
            remoteJid: '120363999@g.us',
            participant: '2348011112222@s.whatsapp.net',
          },
          messageTimestamp: 1710000000,
          pushName: 'Kemi',
          message: { conversation: 'Need a TMS for Lagos fleet' },
          messageBody: 'Need a TMS for Lagos fleet',
          remoteJid: '120363999@g.us',
          id: 'GRP1',
        },
      },
    })
    expect(parsed?.kind).toBe('inbound')
    if (parsed?.kind !== 'inbound') return
    expect(parsed.message.isDirect).toBe(false)
    expect(parsed.message.groupId).toBe('120363999@g.us')
    expect(parsed.message.senderId).toBe('2348011112222')
    expect(parsed.message.text).toContain('TMS')
  })

  it('compares webhook secrets in constant time', () => {
    expect(secretsMatch('abc', 'abc')).toBe(true)
    expect(secretsMatch('abc', 'abd')).toBe(false)
    expect(secretsMatch('', 'abc')).toBe(false)
  })
})

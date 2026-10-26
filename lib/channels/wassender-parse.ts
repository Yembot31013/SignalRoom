import { timingSafeEqual } from 'node:crypto'
import type { DeliveryStatus, ParsedInboundMessage, ParsedWebhookEvent } from '@/lib/channels/types'

const INBOUND_EVENTS = new Set([
  'messages.received',
  'messages-group.received',
  'messages-personal.received',
  'messages.upsert',
  'message',
  'messages.upsert.incoming',
])

const SENT_EVENTS = new Set(['message.sent', 'messages.sent'])
const DELETE_EVENTS = new Set([
  'messages.delete',
  'message.deleted',
  'messages.deleted',
  'message.revoke',
  'messages.revoke',
])
const RECEIPT_EVENTS = new Set(['message-receipt.update', 'messages.update'])

export function parseWassenderWebhook(payload: unknown): ParsedWebhookEvent | null {
  if (!isRecord(payload)) return null
  const event = typeof payload.event === 'string' ? payload.event : ''
  const { data, key } = unwrapWassenderData(payload)
  const ids = collectMessageIds(data, key)
  const externalId = ids[0] ?? ''

  const message = isRecord(data.message) ? data.message : {}
  if (DELETE_EVENTS.has(event) || data.deleted === true || isMessageRevoke(data, message)) {
    const deleteIds = collectDeleteIds(data, key, message)
    const deleteId = deleteIds[0]
    if (!deleteId) return null
    return {
      kind: 'deleted',
      externalId: deleteId,
      ...(deleteIds.length > 1 ? { alternateIds: deleteIds.slice(1) } : {}),
    }
  }
  // message.sent = Wasender accepted an outbound. Never treat messages.update as "sent" —
  // updates carry status 2/3/4 (server/delivered/read) and must stay receipts.
  if (SENT_EVENTS.has(event)) {
    if (!externalId) return null
    const message = isRecord(data.message) ? data.message : {}
    const text = extractText(data, message)
    const quote = extractQuote(data, message)
    // Recipient is the chat remoteJid / to — never cleanedSenderPn (that is us on fromMe).
    const toRaw =
      stringField(data, 'to', 'chatId', 'remoteJid') ||
      stringField(key, 'remoteJid') ||
      stringField(data, 'cleanedSenderPn', 'senderPn')
    return {
      kind: 'sent',
      externalId,
      alternateIds: ids.slice(1),
      to: jidToHandle(toRaw),
      sentAt: timestampToIso(data.timestamp ?? data.messageTimestamp ?? payload.timestamp),
      ...(text ? { text } : {}),
      ...(quote.replyToId ? { replyToId: quote.replyToId } : {}),
      ...(quote.replyToText ? { replyToText: quote.replyToText } : {}),
    }
  }
  if (RECEIPT_EVENTS.has(event)) {
    const status = receiptStatus(data, key)
    if (!externalId || !status) return null
    return { kind: 'receipt', externalId, status, alternateIds: ids.slice(1) }
  }
  if (event && !INBOUND_EVENTS.has(event) && !event.startsWith('messages')) return null

  const inbound = parseInbound(payload, event, data, key)
  return inbound ? { kind: 'inbound', message: inbound } : null
}

function parseInbound(
  payload: Record<string, unknown>,
  event: string,
  data: Record<string, unknown>,
  key: Record<string, unknown>,
): ParsedInboundMessage | null {
  const message = isRecord(data.message) ? data.message : {}
  const remoteJid = stringField(data, 'groupJid', 'remoteJid', 'chatId') || stringField(key, 'remoteJid')
  const fromMe = data.fromMe === true || key.fromMe === true
  if (fromMe || isMessageRevoke(data, message)) return null
  const text = extractText(data, message)
  if (!text) return null
  // Prefer real phone (cleanedSenderPn / senderPn) over privacy LID remoteJid.
  const senderId =
    stringField(data, 'cleanedSenderPn', 'senderPn', 'from', 'senderId', 'participant') ||
    stringField(key, 'cleanedSenderPn', 'senderPn', 'participant') ||
    stringField(key, 'remoteJid') ||
    remoteJid ||
    'unknown'
  const primaryHandle = jidToHandle(senderId)
  const aliasCandidates = [
    stringField(data, 'senderLid', 'cleanedSenderLid'),
    stringField(key, 'senderLid', 'cleanedSenderLid'),
    remoteJid?.endsWith('@lid') ? remoteJid : '',
    stringField(key, 'remoteJid').endsWith('@lid') ? stringField(key, 'remoteJid') : '',
  ]
  const senderAliases = [
    ...new Set(
      aliasCandidates
        .map((value) => (value ? jidToHandle(value) : ''))
        .filter((value) => value.length > 0 && value !== primaryHandle),
    ),
  ]
  const forcedGroup = event === 'messages-group.received'
  const forcedDirect = event === 'messages-personal.received'
  const isGroup =
    forcedGroup ||
    (!forcedDirect &&
      (data.isGroup === true || (typeof remoteJid === 'string' && remoteJid.endsWith('@g.us'))))
  const groupId = isGroup ? remoteJid || senderId : senderId
  const externalId =
    stringField(data, 'id', 'messageId') || stringField(key, 'id') || `${groupId}:${text.slice(0, 24)}`
  const displayName =
    stringField(data, 'verifiedBizName', 'pushName', 'notifyName', 'senderName') || senderId
  const quote = extractQuote(data, message)
  return {
    externalId,
    groupId,
    senderId: primaryHandle,
    senderName: displayName,
    text,
    sentAt: timestampToIso(data.timestamp ?? data.messageTimestamp ?? payload.timestamp),
    isDirect: !isGroup,
    ...(senderAliases.length > 0 ? { senderAliases } : {}),
    ...(quote.replyToId ? { replyToId: quote.replyToId } : {}),
    ...(quote.replyToText ? { replyToText: quote.replyToText } : {}),
  }
}

/**
 * Wasender nests Baileys payloads under `data.messages` (object or array).
 * Flatten that layer so messageBody / key / message are readable.
 */
export function unwrapWassenderData(payload: Record<string, unknown>): {
  data: Record<string, unknown>
  key: Record<string, unknown>
} {
  const root = isRecord(payload.data) ? payload.data : payload
  const nested = isRecord(root.messages)
    ? root.messages
    : Array.isArray(root.messages) && isRecord(root.messages[0])
      ? root.messages[0]
      : null
  const data = nested ? { ...root, ...nested } : root
  const key = isRecord(data.key) ? data.key : {}
  return { data, key }
}

export function jidToHandle(value: string): string {
  return value
    .replace(/@s\.whatsapp\.net$/i, '')
    .replace(/@g\.us$/i, '')
    .replace(/@lid$/i, '')
    .replace(/@c\.us$/i, '')
}

export function secretsMatch(left: string, right: string): boolean {
  if (!left || !right) return false
  const a = Buffer.from(left)
  const b = Buffer.from(right)
  if (a.length !== b.length) return false
  return timingSafeEqual(a, b)
}

/**
 * Prefer WhatsApp key.id (hex) over Wasender numeric msgId — receipts use key.id.
 * Returns de-duplicated candidates so we can dual-anchor and resolve either form.
 */
export function collectMessageIds(
  data: Record<string, unknown>,
  key: Record<string, unknown>,
): string[] {
  const waKey = stringField(key, 'id')
  const topId = stringField(data, 'id', 'messageId')
  const msgId = stringField(data, 'msgId')
  const preferWa = (value: string) => value.length > 0 && !/^\d+$/.test(value)
  const ordered = [
    preferWa(waKey) ? waKey : '',
    preferWa(topId) ? topId : '',
    waKey,
    topId,
    msgId,
  ]
  return [...new Set(ordered.filter((value) => value.length > 0))]
}

/** Baileys / Wasender ack: 2=server, 3=delivered, 4=read (5=played → read). */
function receiptStatus(
  data: Record<string, unknown>,
  key: Record<string, unknown>,
): DeliveryStatus | null {
  const raw = stringField(data, 'status', 'ack', 'receipt') || stringField(key, 'status')
  const normalized = raw.toLowerCase()
  if (normalized === '2' || normalized === 'server' || normalized === 'sent') return 'sent'
  if (normalized === '3' || normalized === 'delivery' || normalized === 'delivered') return 'delivered'
  if (
    normalized === '4' ||
    normalized === '5' ||
    normalized === 'read' ||
    normalized === 'played'
  ) {
    return 'read'
  }
  if (normalized === 'error' || normalized === 'failed' || normalized === '0') return 'failed'
  return null
}

/** Baileys revoke: protocol type 0, stub type 1, or a keys[] delete (including fromMe). */
export function isMessageRevoke(
  data: Record<string, unknown>,
  message: Record<string, unknown>,
): boolean {
  const protocol = isRecord(message.protocolMessage)
    ? message.protocolMessage
    : isRecord(data.protocolMessage)
      ? data.protocolMessage
      : null
  if (protocol) {
    const type = protocol.type
    if (type === 0 || type === '0' || type === 'REVOKE' || type === 'revoke') return true
  }
  const stub = data.messageStubType ?? message.messageStubType
  if (stub === 1 || stub === '1' || stub === 'REVOKE') return true
  const update = isRecord(data.update) ? data.update : null
  if (update && (update.status === 'REVOKED' || update.status === 'revoke')) return true
  return false
}

function collectDeleteIds(
  data: Record<string, unknown>,
  key: Record<string, unknown>,
  message: Record<string, unknown>,
): string[] {
  const ids: string[] = []
  const protocol = isRecord(message.protocolMessage) ? message.protocolMessage : null
  if (protocol && isRecord(protocol.key)) {
    ids.push(...collectMessageIds(protocol, protocol.key))
  }
  if (Array.isArray(data.keys)) {
    for (const row of data.keys) {
      if (!isRecord(row)) continue
      const nestedKey = isRecord(row.key) ? row.key : row
      ids.push(...collectMessageIds(row, nestedKey))
    }
  }
  if (ids.length === 0) ids.push(...collectMessageIds(data, key))
  return [...new Set(ids.filter((value) => value.length > 0))]
}

function extractText(data: Record<string, unknown>, message: Record<string, unknown>): string {
  const direct = stringField(data, 'messageBody', 'body', 'text', 'caption')
  if (direct) return direct
  const conversation = stringField(message, 'conversation')
  if (conversation) return conversation
  const extended = isRecord(message.extendedTextMessage)
    ? stringField(message.extendedTextMessage, 'text')
    : ''
  if (extended) return extended
  for (const nestKey of [
    'imageMessage',
    'videoMessage',
    'documentMessage',
    'buttonsResponseMessage',
    'templateButtonReplyMessage',
    'listResponseMessage',
  ] as const) {
    const nested = isRecord(message[nestKey]) ? message[nestKey] : null
    if (!nested) continue
    const caption =
      stringField(nested, 'caption', 'text', 'selectedDisplayText', 'title', 'description') ||
      (isRecord(nested.singleSelectReply)
        ? stringField(nested.singleSelectReply, 'selectedRowId')
        : '')
    if (caption) return caption
  }
  return ''
}

/** Baileys swipe-to-reply / quote context (inbound or phone outbound). */
function extractQuote(
  data: Record<string, unknown>,
  message: Record<string, unknown>,
): { replyToId?: string; replyToText?: string } {
  const context =
    (isRecord(data.contextInfo) ? data.contextInfo : null) ||
    (isRecord(message.extendedTextMessage) && isRecord(message.extendedTextMessage.contextInfo)
      ? message.extendedTextMessage.contextInfo
      : null) ||
    findNestedContextInfo(message)
  if (!context) return {}
  const replyToId =
    stringField(context, 'stanzaId', 'id', 'quotedMessageId') || undefined
  const quoted = isRecord(context.quotedMessage) ? context.quotedMessage : null
  const replyToText = quoted
    ? extractText({}, quoted).slice(0, 500) || undefined
    : stringField(context, 'quotedMessageBody', 'quotedText').slice(0, 500) || undefined
  if (!replyToId && !replyToText) return {}
  return {
    ...(replyToId ? { replyToId } : {}),
    ...(replyToText ? { replyToText } : {}),
  }
}

function findNestedContextInfo(message: Record<string, unknown>): Record<string, unknown> | null {
  for (const nestKey of [
    'imageMessage',
    'videoMessage',
    'documentMessage',
    'audioMessage',
    'extendedTextMessage',
  ] as const) {
    const nested = isRecord(message[nestKey]) ? message[nestKey] : null
    if (nested && isRecord(nested.contextInfo)) return nested.contextInfo
  }
  return null
}

/** Why parseWassenderWebhook returned null — for webhook logs. */
export function diagnoseWassenderIgnore(payload: unknown): string {
  if (!isRecord(payload)) return 'invalid_payload'
  const event = typeof payload.event === 'string' ? payload.event : ''
  const { data, key } = unwrapWassenderData(payload)

  if (
    event &&
    !INBOUND_EVENTS.has(event) &&
    !DELETE_EVENTS.has(event) &&
    !SENT_EVENTS.has(event) &&
    !RECEIPT_EVENTS.has(event) &&
    !event.startsWith('messages')
  ) {
    return `unhandled_event:${event || 'unknown'}`
  }

  const earlyMessage = isRecord(data.message) ? data.message : {}
  if (DELETE_EVENTS.has(event) || data.deleted === true || isMessageRevoke(data, earlyMessage)) {
    return 'delete_missing_id'
  }
  if (SENT_EVENTS.has(event)) {
    return 'sent_missing_id'
  }
  if (RECEIPT_EVENTS.has(event)) {
    return 'receipt_missing_id_or_status'
  }

  if (data.fromMe === true || key.fromMe === true) return 'from_me'
  const message = isRecord(data.message) ? data.message : {}
  if (!extractText(data, message)) {
    if (isRecord(message.reactionMessage) || isRecord(data.reactionMessage)) return 'reaction_no_text'
    if (isRecord(message.stickerMessage)) return 'sticker_no_text'
    if (isRecord(message.audioMessage)) return 'audio_no_text'
    if (isRecord(message.imageMessage) || isRecord(message.videoMessage)) {
      return 'media_without_caption'
    }
    return 'empty_text'
  }
  return 'unparsed'
}

function timestampToIso(value: unknown): string {
  if (typeof value === 'number') {
    const ms = value < 10_000_000_000 ? value * 1000 : value
    return new Date(ms).toISOString()
  }
  if (typeof value === 'string' && value.trim()) {
    const asNumber = Number(value)
    if (!Number.isNaN(asNumber)) return timestampToIso(asNumber)
    const parsed = Date.parse(value)
    if (!Number.isNaN(parsed)) return new Date(parsed).toISOString()
  }
  return new Date().toISOString()
}

function stringField(record: Record<string, unknown>, ...keys: string[]): string {
  for (const key of keys) {
    const value = record[key]
    if (typeof value === 'string' && value.trim()) return value.trim()
    if (typeof value === 'number' && Number.isFinite(value)) return String(value)
  }
  return ''
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

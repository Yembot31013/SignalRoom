import { timingSafeEqual } from 'node:crypto'
import type { ParsedInboundMessage } from '@/lib/channels/types'

const MESSAGE_EVENTS = new Set([
  'messages.received',
  'messages.upsert',
  'message',
  'messages.upsert.incoming',
])

export function secretsMatch(left: string, right: string): boolean {
  if (!left || !right) return false
  const a = Buffer.from(left)
  const b = Buffer.from(right)
  if (a.length !== b.length) return false
  return timingSafeEqual(a, b)
}

export function parseWassenderWebhook(payload: unknown): ParsedInboundMessage | null {
  if (!isRecord(payload)) return null
  const event = typeof payload.event === 'string' ? payload.event : ''
  if (event && !MESSAGE_EVENTS.has(event) && !event.startsWith('messages.')) {
    return null
  }
  const data = isRecord(payload.data) ? payload.data : payload
  const key = isRecord(data.key) ? data.key : {}
  const message = isRecord(data.message) ? data.message : {}
  const remoteJid = stringField(data, 'groupJid', 'remoteJid', 'chatId') || stringField(key, 'remoteJid')
  const fromMe = data.fromMe === true || key.fromMe === true
  if (fromMe) return null
  const text = extractText(data, message)
  if (!text) return null
  const senderId =
    stringField(data, 'from', 'senderId', 'participant') ||
    stringField(key, 'participant', 'remoteJid') ||
    'unknown'
  const isGroup =
    data.isGroup === true ||
    (typeof remoteJid === 'string' && remoteJid.endsWith('@g.us'))
  const groupId = isGroup ? remoteJid || senderId : senderId
  const externalId =
    stringField(data, 'id', 'messageId') || stringField(key, 'id') || `${groupId}:${text.slice(0, 24)}`
  const sentAt = timestampToIso(data.timestamp ?? data.messageTimestamp ?? payload.timestamp)
  return {
    externalId,
    groupId,
    senderId: senderId.replace(/@s\.whatsapp\.net$/i, ''),
    senderName: stringField(data, 'pushName', 'notifyName', 'senderName') || senderId,
    text,
    sentAt,
    isDirect: !isGroup,
  }
}

function extractText(data: Record<string, unknown>, message: Record<string, unknown>): string {
  const direct = stringField(data, 'messageBody', 'body', 'text')
  if (direct) return direct
  const conversation = stringField(message, 'conversation')
  if (conversation) return conversation
  const extended = isRecord(message.extendedTextMessage)
    ? stringField(message.extendedTextMessage, 'text')
    : ''
  return extended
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
  }
  return ''
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

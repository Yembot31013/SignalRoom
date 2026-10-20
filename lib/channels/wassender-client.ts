import { AppError } from '@/lib/errors'
import { getEnv } from '@/lib/env'
import { logger } from '@/lib/logger'

export const WASSENDER_API_BASE = 'https://www.wasenderapi.com/api'

export const WASSENDER_WEBHOOK_EVENTS = [
  'messages.received',
  'messages-group.received',
  'messages-personal.received',
  'message.sent',
  'messages.delete',
  'message-receipt.update',
  'messages.update',
  'session.status',
] as const

type Json = Record<string, unknown>

export type WassenderSession = {
  id: number
  name?: string
  phone_number?: string
  status?: string
  webhook_url?: string | null
  webhook_secret?: string
  api_key?: string
}

export type WassenderGroup = {
  jid: string
  name: string
  memberCount?: number
  avatarUrl?: string
}

export type WassenderLiveStatus =
  | 'connected'
  | 'connecting'
  | 'disconnected'
  | 'need_scan'
  | 'need_passkey'
  | 'logged_out'
  | 'expired'
  | 'unknown'

export function wassenderApiBase(): string {
  return WASSENDER_API_BASE
}

export function hasWassenderKey(): boolean {
  return Boolean(getEnv().WASSENDER_API_KEY)
}

export function isWassenderConnected(status: string | undefined): boolean {
  return (status ?? '').toLowerCase() === 'connected'
}

async function wassenderFetch(path: string, init?: RequestInit): Promise<unknown> {
  const env = getEnv()
  if (!env.WASSENDER_API_KEY) {
    throw new AppError('channel_disconnected', 'Add WASSENDER_API_KEY from the Wasender dashboard.')
  }
  const url = `${wassenderApiBase()}${path.startsWith('/') ? path : `/${path}`}`
  const response = await fetch(url, {
    ...init,
    headers: {
      Authorization: `Bearer ${env.WASSENDER_API_KEY}`,
      Accept: 'application/json',
      'Content-Type': 'application/json',
      ...init?.headers,
    },
  })
  const body: unknown = await response.json().catch(() => null)
  if (!response.ok) {
    const message = errorMessage(body) || `Wasender request failed (${response.status}).`
    logger.warn('wassender.api', message, { path, status: response.status })
    throw new AppError('upstream', message, { status: response.status })
  }
  return body
}

/** Session API key endpoint — returns live QR/link state. */
export async function getWassenderLiveStatus(): Promise<WassenderLiveStatus> {
  const body = await wassenderFetch('/status')
  if (isRecord(body) && typeof body.status === 'string') {
    return normalizeLiveStatus(body.status)
  }
  if (isRecord(body) && isRecord(body.data) && typeof body.data.status === 'string') {
    return normalizeLiveStatus(body.data.status)
  }
  return 'unknown'
}

export async function listWassenderSessions(): Promise<WassenderSession[]> {
  const body = await wassenderFetch('/whatsapp-sessions')
  return asSessionList(body)
}

export async function updateWassenderWebhook(
  sessionId: number,
  webhookUrl: string,
): Promise<WassenderSession | null> {
  const body = await wassenderFetch(`/whatsapp-sessions/${sessionId}`, {
    method: 'PUT',
    body: JSON.stringify({
      webhook_url: webhookUrl,
      webhook_enabled: true,
      webhook_events: [...WASSENDER_WEBHOOK_EVENTS],
      ignore_groups: false,
    }),
  })
  return asSession(body)
}

export async function listWassenderGroups(): Promise<WassenderGroup[]> {
  const body = await wassenderFetch('/groups')
  const data = unwrapData(body)
  const rows = Array.isArray(data)
    ? data
    : isRecord(data) && Array.isArray(data.items)
      ? data.items
      : []
  return rows.flatMap((row) => {
    if (!isRecord(row)) return []
    const jid =
      (typeof row.id === 'string' && row.id) ||
      (typeof row.jid === 'string' && row.jid) ||
      ''
    if (!jid) return []
    const name = typeof row.name === 'string' && row.name ? row.name : jid
    const memberCount = readMemberCount(row)
    const avatarUrl =
      (typeof row.imgUrl === 'string' && row.imgUrl.startsWith('http') && row.imgUrl) ||
      (typeof row.picture === 'string' && row.picture.startsWith('http') && row.picture) ||
      (typeof row.avatarUrl === 'string' && row.avatarUrl.startsWith('http') && row.avatarUrl) ||
      undefined
    return [
      {
        jid,
        name,
        ...(memberCount !== undefined ? { memberCount } : {}),
        ...(avatarUrl ? { avatarUrl } : {}),
      },
    ]
  })
}

export type WassenderGroupMetadata = {
  jid: string
  name: string
  description: string
  owner?: string
  memberCount?: number
  createdAt?: string
}

export async function getWassenderGroupMetadata(groupJid: string): Promise<WassenderGroupMetadata> {
  const encoded = encodeURIComponent(groupJid)
  const body = await wassenderFetch(`/groups/${encoded}/metadata`)
  const data = unwrapData(body)
  if (!isRecord(data)) {
    throw new AppError('upstream', 'Wasender returned empty group metadata.')
  }
  const jid =
    (typeof data.jid === 'string' && data.jid) ||
    (typeof data.id === 'string' && data.id) ||
    groupJid
  const name =
    (typeof data.subject === 'string' && data.subject) ||
    (typeof data.name === 'string' && data.name) ||
    jid
  const description =
    (typeof data.desc === 'string' && data.desc) ||
    (typeof data.description === 'string' && data.description) ||
    ''
  const owner =
    (typeof data.owner === 'string' && data.owner) ||
    (isRecord(data.owner) && typeof data.owner.jid === 'string' ? data.owner.jid : undefined)
  const memberCount =
    readMemberCount(data) ??
    (Array.isArray(data.participants) ? data.participants.length : undefined)
  const createdRaw = data.creation ?? data.createdAt
  const createdAt =
    typeof createdRaw === 'number' && Number.isFinite(createdRaw)
      ? new Date(createdRaw * (createdRaw < 1e12 ? 1000 : 1)).toISOString()
      : typeof createdRaw === 'string'
        ? createdRaw
        : undefined
  return {
    jid,
    name,
    description,
    ...(owner ? { owner } : {}),
    ...(memberCount !== undefined ? { memberCount } : {}),
    ...(createdAt ? { createdAt } : {}),
  }
}

export type WassenderContactInfo = {
  id: string
  name: string
  notify?: string
  verifiedName?: string
  imgUrl?: string
  /** WhatsApp about / status text when available. */
  status?: string
}

/** Lookup a contact by E.164 phone or JID — includes about/status when Wasender has it. */
export async function getWassenderContactInfo(
  contactPhoneOrJid: string,
): Promise<WassenderContactInfo | null> {
  const handle = contactPhoneOrJid
    .replace(/@s\.whatsapp\.net$/i, '')
    .replace(/@c\.us$/i, '')
    .replace(/@lid$/i, '')
    .trim()
  if (!handle) return null
  try {
    const body = await wassenderFetch(`/contacts/${encodeURIComponent(handle)}`)
    const data = unwrapData(body)
    if (!isRecord(data)) return null
    const id =
      (typeof data.id === 'string' && data.id) ||
      (typeof data.jid === 'string' && data.jid) ||
      handle
    const name =
      (typeof data.name === 'string' && data.name) ||
      (typeof data.notify === 'string' && data.notify) ||
      (typeof data.verifiedName === 'string' && data.verifiedName) ||
      handle
    return {
      id,
      name,
      ...(typeof data.notify === 'string' && data.notify ? { notify: data.notify } : {}),
      ...(typeof data.verifiedName === 'string' && data.verifiedName
        ? { verifiedName: data.verifiedName }
        : {}),
      ...(typeof data.imgUrl === 'string' && data.imgUrl ? { imgUrl: data.imgUrl } : {}),
      ...(typeof data.status === 'string' && data.status ? { status: data.status } : {}),
    }
  } catch (error) {
    logger.warn('wassender.contact', 'contact lookup failed', {
      handle,
      error: error instanceof Error ? error.message : 'unknown',
    })
    return null
  }
}

/** Profile picture URL for a contact (Wasender CDN). */
export async function getWassenderContactPicture(
  contactPhoneOrJid: string,
): Promise<string | null> {
  const handle = contactPhoneOrJid
    .replace(/@s\.whatsapp\.net$/i, '')
    .replace(/@c\.us$/i, '')
    .replace(/@lid$/i, '')
    .trim()
  if (!handle) return null
  try {
    const body = await wassenderFetch(`/contacts/${encodeURIComponent(handle)}/picture`)
    const data = unwrapData(body)
    if (!isRecord(data)) return null
    if (typeof data.imgUrl === 'string' && data.imgUrl.startsWith('http')) return data.imgUrl
    if (typeof data.url === 'string' && data.url.startsWith('http')) return data.url
    return null
  } catch (error) {
    logger.debug('wassender.contact', 'picture lookup failed', {
      handle,
      error: error instanceof Error ? error.message : 'unknown',
    })
    return null
  }
}

export async function getWassenderGroupParticipants(
  groupJid: string,
): Promise<Array<{ id: string; jid?: string; admin?: string; isAdmin: boolean }>> {
  const encoded = encodeURIComponent(groupJid)
  const body = await wassenderFetch(`/groups/${encoded}/participants`)
  const data = unwrapData(body)
  if (!Array.isArray(data)) return []
  return data.flatMap((row) => {
    if (!isRecord(row)) return []
    const id =
      (typeof row.jid === 'string' && row.jid) ||
      (typeof row.pn === 'string' && row.pn) ||
      (typeof row.id === 'string' && row.id) ||
      ''
    if (!id) return []
    const admin = typeof row.admin === 'string' ? row.admin : undefined
    const isAdmin =
      row.isAdmin === true ||
      row.isSuperAdmin === true ||
      (typeof admin === 'string' && admin.length > 0 && admin !== 'null')
    return [
      {
        id,
        ...(typeof row.jid === 'string' ? { jid: row.jid } : {}),
        ...(admin ? { admin } : {}),
        isAdmin,
      },
    ]
  })
}

function readMemberCount(row: Json): number | undefined {
  for (const key of ['size', 'participantsCount', 'participantCount', 'membersCount', 'memberCount']) {
    const value = row[key]
    if (typeof value === 'number' && Number.isFinite(value) && value >= 0) return value
  }
  if (Array.isArray(row.participants)) return row.participants.length
  return undefined
}

function normalizeLiveStatus(raw: string): WassenderLiveStatus {
  const status = raw.toLowerCase()
  if (
    status === 'connected' ||
    status === 'connecting' ||
    status === 'disconnected' ||
    status === 'need_scan' ||
    status === 'need_passkey' ||
    status === 'logged_out' ||
    status === 'expired'
  ) {
    return status
  }
  return 'unknown'
}

function unwrapData(body: unknown): unknown {
  if (isRecord(body) && 'data' in body) return body.data
  return body
}

function asSessionList(body: unknown): WassenderSession[] {
  const data = unwrapData(body)
  if (!Array.isArray(data)) return []
  return data.flatMap((row) => {
    const session = coerceSession(row)
    return session ? [session] : []
  })
}

function asSession(body: unknown): WassenderSession | null {
  return coerceSession(unwrapData(body))
}

function coerceSession(value: unknown): WassenderSession | null {
  if (!isRecord(value) || typeof value.id !== 'number') return null
  return {
    id: value.id,
    name: typeof value.name === 'string' ? value.name : undefined,
    phone_number: typeof value.phone_number === 'string' ? value.phone_number : undefined,
    status: typeof value.status === 'string' ? value.status : undefined,
    webhook_url: typeof value.webhook_url === 'string' ? value.webhook_url : null,
    webhook_secret: typeof value.webhook_secret === 'string' ? value.webhook_secret : undefined,
    api_key: typeof value.api_key === 'string' ? value.api_key : undefined,
  }
}

/** Send a 1:1 text DM. `to` should be E.164 (+234…) or digits. */
export async function sendWassenderTextMessage(input: {
  to: string
  text: string
}): Promise<{ externalId: string; alternateIds?: string[] }> {
  const to = normalizeWhatsAppRecipient(input.to)
  const body = await wassenderFetch('/send-message', {
    method: 'POST',
    body: JSON.stringify({ to, text: input.text }),
  })
  return parseWassenderSendResult(body, to)
}

/** Send a 1:1 video DM from a public URL (Wasender pulls the file). */
export async function sendWassenderVideoMessage(input: {
  to: string
  videoUrl: string
  caption?: string
}): Promise<{ externalId: string; alternateIds?: string[] }> {
  const to = normalizeWhatsAppRecipient(input.to)
  const caption = input.caption?.trim()
  const body = await wassenderFetch('/send-message', {
    method: 'POST',
    body: JSON.stringify({
      to,
      videoUrl: input.videoUrl,
      ...(caption ? { caption, text: caption } : {}),
    }),
  })
  return parseWassenderSendResult(body, to)
}

function parseWassenderSendResult(
  body: unknown,
  to: string,
): { externalId: string; alternateIds?: string[] } {
  const data = unwrapData(body)
  const dataRecord = isRecord(data) ? data : null
  const key = dataRecord && isRecord(dataRecord.key) ? dataRecord.key : null
  const waId =
    (key && typeof key.id === 'string' && key.id.trim()) ||
    (dataRecord &&
    typeof dataRecord.id === 'string' &&
    dataRecord.id.trim() &&
    !/^\d+$/.test(dataRecord.id)
      ? dataRecord.id.trim()
      : '')
  const numericMsgId =
    dataRecord && dataRecord.msgId !== undefined
      ? String(dataRecord.msgId)
      : dataRecord && typeof dataRecord.id === 'number'
        ? String(dataRecord.id)
        : dataRecord && typeof dataRecord.id === 'string' && /^\d+$/.test(dataRecord.id)
          ? dataRecord.id
          : ''
  // Prefer WhatsApp key.id — messages.update receipts use that, not Wasender msgId.
  const externalId = waId || numericMsgId || createFallbackMsgId(to)
  const alternateIds = [waId, numericMsgId].filter(
    (value, index, all) => value.length > 0 && value !== externalId && all.indexOf(value) === index,
  )
  return {
    externalId,
    ...(alternateIds.length > 0 ? { alternateIds } : {}),
  }
}

/**
 * Best-effort: tuck an outreach chat into WhatsApp Archived (and mute) on the linked phone
 * so SignalRoom DMs don't drown personal chats. Wasender shapes vary — never throws.
 */
export async function tryArchiveWassenderChat(handle: string): Promise<boolean> {
  const jids = toWhatsAppChatJids(handle)
  if (jids.length === 0) return false

  for (const jid of jids) {
    const attempts: Array<{ path: string; init: RequestInit }> = [
      {
        path: `/chats/${encodeURIComponent(jid)}`,
        init: {
          method: 'PATCH',
          body: JSON.stringify({ archived: true, mute: true, muted: true }),
        },
      },
      {
        path: `/chats/${encodeURIComponent(jid)}/archive`,
        init: { method: 'PUT', body: JSON.stringify({ archived: true }) },
      },
      {
        path: `/chats/archive`,
        init: {
          method: 'POST',
          body: JSON.stringify({ chatId: jid, jid, archived: true }),
        },
      },
    ]
    for (const attempt of attempts) {
      try {
        await wassenderFetch(attempt.path, attempt.init)
        logger.info('wassender.archive', 'chat archived on phone', { jid, path: attempt.path })
        // Mute is separate on some backends — soft follow-up.
        void tryMuteWassenderChat(jid).catch(() => undefined)
        return true
      } catch (error) {
        logger.debug('wassender.archive', 'archive attempt failed', {
          path: attempt.path,
          jid,
          error: error instanceof Error ? error.message : String(error),
        })
      }
    }
  }
  return false
}

async function tryMuteWassenderChat(jid: string): Promise<void> {
  const attempts: Array<{ path: string; init: RequestInit }> = [
    {
      path: `/chats/${encodeURIComponent(jid)}`,
      init: { method: 'PATCH', body: JSON.stringify({ mute: true, muted: true }) },
    },
    {
      path: `/chats/${encodeURIComponent(jid)}/mute`,
      init: { method: 'PUT', body: JSON.stringify({ mute: true }) },
    },
  ]
  for (const attempt of attempts) {
    try {
      await wassenderFetch(attempt.path, attempt.init)
      return
    } catch {
      // soft
    }
  }
}

function normalizeWhatsAppRecipient(raw: string): string {
  const trimmed = raw.trim()
  if (trimmed.startsWith('+')) return trimmed
  if (trimmed.includes('@')) return trimmed.replace(/@.+$/, '')
  const digits = trimmed.replace(/\D/g, '')
  return digits ? `+${digits}` : trimmed
}

/** Baileys-style JIDs used by Wasender — try both suffixes. */
export function toWhatsAppChatJids(raw: string): string[] {
  const digits = raw.replace(/\D/g, '')
  if (!digits) return []
  return [`${digits}@s.whatsapp.net`, `${digits}@c.us`]
}

function createFallbackMsgId(to: string): string {
  return `wa_${to.replace(/\D/g, '')}_${Date.now()}`
}

function errorMessage(body: unknown): string {
  if (!isRecord(body)) return ''
  if (typeof body.message === 'string') return body.message
  if (typeof body.error === 'string') return body.error
  return ''
}

function isRecord(value: unknown): value is Json {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

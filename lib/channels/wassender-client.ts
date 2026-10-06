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

export function wassenderApiBase(): string {
  return WASSENDER_API_BASE
}

export function hasWassenderKey(): boolean {
  return Boolean(getEnv().WASSENDER_API_KEY)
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

export async function listWassenderGroups(): Promise<Array<{ jid: string; name: string }>> {
  const body = await wassenderFetch('/groups')
  const data = unwrapData(body)
  const rows = Array.isArray(data) ? data : isRecord(data) && Array.isArray(data.items) ? data.items : []
  return rows.flatMap((row) => {
    if (!isRecord(row)) return []
    const jid = typeof row.jid === 'string' ? row.jid : typeof row.id === 'string' ? row.id : ''
    if (!jid) return []
    const name = typeof row.name === 'string' && row.name ? row.name : jid
    return [{ jid, name }]
  })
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

function errorMessage(body: unknown): string {
  if (!isRecord(body)) return ''
  if (typeof body.message === 'string') return body.message
  if (typeof body.error === 'string') return body.error
  return ''
}

function isRecord(value: unknown): value is Json {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

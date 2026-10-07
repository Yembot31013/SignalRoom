import type { ParsedWebhookEvent } from '@/lib/channels/types'
import { diagnoseWassenderIgnore } from '@/lib/channels/wassender-parse'
import { logger } from '@/lib/logger'
import { whatsappWebhookPath } from '@/lib/http/public-origin'

const RAW_BODY_LOG_LIMIT = 48_000

export type WebhookRequestTrace = {
  method: string
  path: string
  url: string
  host?: string
  forwardedProto?: string
}

export function buildWebhookRequestTrace(request: Request): WebhookRequestTrace {
  let path = whatsappWebhookPath()
  let url = path
  try {
    const parsed = new URL(request.url)
    path = parsed.pathname
    url = `${parsed.pathname}${parsed.search}`
  } catch {
    // keep defaults
  }
  const host =
    request.headers.get('x-forwarded-host') || request.headers.get('host') || undefined
  const forwardedProto = request.headers.get('x-forwarded-proto') || undefined
  return {
    method: request.method,
    path,
    url,
    ...(host ? { host } : {}),
    ...(forwardedProto ? { forwardedProto } : {}),
  }
}

/** Log the proxy/app URL hit — separate from Wasender body. */
export function logWebhookRequestHit(scope: string, trace: WebhookRequestTrace): void {
  const hostPart = trace.host ? ` via host ${trace.host}` : ''
  const protoPart = trace.forwardedProto ? ` (${trace.forwardedProto})` : ''
  logger.info(
    scope,
    `${trace.method} ${trace.path}${hostPart}${protoPart} — endpoint reached`,
    { path: trace.path, url: trace.url, method: trace.method, host: trace.host },
  )
}

/** Log the raw Wasender payload exactly as received (not rewritten). */
export function logWassenderRawBody(scope: string, raw: string): void {
  const bytes = raw.length
  if (!raw) {
    logger.info(scope, 'Wasender raw body is empty (0 bytes).')
    return
  }
  const truncated = bytes > RAW_BODY_LOG_LIMIT
  const body = truncated ? `${raw.slice(0, RAW_BODY_LOG_LIMIT)}…[truncated ${bytes - RAW_BODY_LOG_LIMIT} bytes]` : raw
  logger.info(scope, `Wasender raw body (${bytes} bytes)${truncated ? ' — truncated for log size' : ''}:`)
  // Second line keeps the JSON intact / easy to copy from log viewers.
  console.log(body)
}

export function explainSignatureDecision(trusted: boolean, hasSignatureHeader: boolean): string {
  if (trusted) {
    return hasSignatureHeader
      ? 'Signature check PASSED — webhook secret matched. Proceeding to parse Wasender JSON.'
      : 'Signature check PASSED — no signature header required in this setup (or secret matched). Proceeding to parse Wasender JSON.'
  }
  return hasSignatureHeader
    ? 'Signature check FAILED — x-webhook-signature present but did not match. Rejecting with 401; body will not be ingested.'
    : 'Signature check FAILED — missing/invalid webhook signature. Rejecting with 401; body will not be ingested.'
}

export function explainJsonParseDecision(ok: boolean): string {
  return ok
    ? 'JSON parse PASSED — payload is valid JSON. Proceeding to classify the Wasender event.'
    : 'JSON parse FAILED — body is not valid JSON. Rejecting with 400.'
}

export function explainParseDecision(
  payload: unknown,
  parsed: ParsedWebhookEvent | null,
): { reason: string; statement: string } {
  if (parsed) {
    if (parsed.kind === 'inbound') {
      const m = parsed.message
      return {
        reason: 'parsed_inbound',
        statement: [
          `Parse PASSED — treated as inbound ${m.isDirect ? 'direct (1:1)' : 'group'} message.`,
          `externalId=${m.externalId}; groupId/chat=${m.groupId}; sender=${m.senderName} (${m.senderId});`,
          `textPreview="${m.text.slice(0, 120)}${m.text.length > 120 ? '…' : ''}".`,
          'Proceeding to ingest gates (active listener / system-DM / dedupe).',
        ].join(' '),
      }
    }
    if (parsed.kind === 'deleted') {
      return {
        reason: 'parsed_deleted',
        statement: `Parse PASSED — message delete for externalId=${parsed.externalId}. Proceeding to mark deleted if we already anchored that id.`,
      }
    }
    if (parsed.kind === 'sent') {
      return {
        reason: 'parsed_sent',
        statement: `Parse PASSED — outbound sent receipt for externalId=${parsed.externalId} to=${parsed.to}. Proceeding only if SignalRoom already anchored this send.`,
      }
    }
    return {
      reason: 'parsed_receipt',
      statement: `Parse PASSED — delivery receipt externalId=${parsed.externalId} status=${parsed.status}. Proceeding only if SignalRoom already anchored this send.`,
    }
  }

  const reason = diagnoseWassenderIgnore(payload)
  return { reason, statement: explainIgnoreReason(payload, reason) }
}

export function explainIgnoreReason(payload: unknown, reason: string): string {
  const event =
    payload && typeof payload === 'object' && payload !== null && 'event' in payload
      ? String((payload as { event?: unknown }).event ?? 'unknown')
      : 'unknown'

  switch (reason) {
    case 'from_me':
      return `Parse SKIPPED — event "${event}" is fromMe=true (your own WhatsApp send). We do not ingest own messages as group/DM leads. Done.`
    case 'empty_text':
      return `Parse SKIPPED — event "${event}" has no usable text body. Nothing to store. Done.`
    case 'reaction_no_text':
      return `Parse SKIPPED — event "${event}" is a reaction emoji, not a text message. Done.`
    case 'sticker_no_text':
      return `Parse SKIPPED — event "${event}" is a sticker with no caption. Done.`
    case 'audio_no_text':
      return `Parse SKIPPED — event "${event}" is audio/voice with no transcribed text. Done.`
    case 'media_without_caption':
      return `Parse SKIPPED — event "${event}" is image/video/document without a caption. Done.`
    case 'delete_missing_id':
      return `Parse SKIPPED — delete event "${event}" arrived without a message id, so we cannot mark anything. Done.`
    case 'sent_missing_id':
      return `Parse SKIPPED — sent event "${event}" arrived without a message id. Done.`
    case 'receipt_missing_id_or_status':
      return `Parse SKIPPED — receipt/update event "${event}" missing id or status. Done.`
    case 'invalid_payload':
      return 'Parse SKIPPED — payload is not a JSON object. Done.'
    default:
      if (reason.startsWith('unhandled_event:')) {
        return `Parse SKIPPED — event "${event}" is not a message/send/delete/receipt we handle (status/session/noise). Done.`
      }
      return `Parse SKIPPED — event "${event}" could not be classified (reason=${reason}). Done.`
  }
}

export function explainIngestDecision(result: {
  accepted: boolean
  duplicate?: boolean
  ignored?: boolean
  reason?: string
}): string {
  const code = result.reason ?? (result.accepted ? 'accepted' : 'unknown')
  switch (code) {
    case 'stored_group':
      return 'Ingest DONE — group message stored under active listener(s). Roster/snippet updated.'
    case 'stored_dm':
      return 'Ingest DONE — personal reply stored under a SignalRoom-initiated lead thread.'
    case 'duplicate':
      return 'Ingest SKIPPED — duplicate external id (already claimed). No second write.'
    case 'no_active_listener':
      return 'Ingest SKIPPED — no active (non-paused) listener is attached to this group. Message dropped.'
    case 'dm_not_system_initiated':
      return 'Ingest SKIPPED — personal chat was not started by SignalRoom outreach. Cold DMs are ignored.'
    case 'deleted_marked':
      return 'Ingest DONE — delete applied to the previously anchored message.'
    case 'delete_no_anchor':
      return 'Ingest SKIPPED — delete for an id we never stored. Nothing to mark.'
    case 'sent_applied':
    case 'receipt_applied':
      return `Ingest DONE — ${code.replace('_applied', '')} status applied to system-anchored outbound.`
    case 'sent_no_anchor':
    case 'receipt_no_anchor':
      return `Ingest SKIPPED — ${code.replace('_no_anchor', '')} for an id SignalRoom did not send. Phone-side noise ignored.`
    default:
      if (result.accepted) {
        return `Ingest DONE — accepted (reason=${code}).`
      }
      if (result.ignored || result.duplicate) {
        return `Ingest SKIPPED — ${code}.`
      }
      return `Ingest finished — accepted=${result.accepted} reason=${code}.`
  }
}

import type { Lead } from '@/lib/schemas'

export type SendFailureKind = 'entity' | 'flood' | 'privacy' | 'other'

export type SendFailureInfo = {
  message: string
  time?: string
  /** Operator can attempt recovery from Inbox (Send now / Prepare contact). */
  retryable: boolean
  kind: SendFailureKind
  /**
   * Entity / peer missing — Send now stays disabled until Prepare contact
   * succeeds (light group lookup). Not a full archive sync.
   */
  needsPeerWarm: boolean
  /** Short operator-facing next step (never claims silent auto-retry). */
  actionHint: string
}

const FAILURE_NOTE =
  /(?:First DM|Follow-up|DM) failed(?: to send)?(?: — nothing was delivered)?[.\s:—-]*(.*)/i

/** Errors the operator cannot clear by preparing / waiting / retrying from Inbox. */
const UNRETRYABLE =
  /only accept(?:s)? DMs from contacts|Ask them to DM you|blocked your Telegram|cannot DM\.|deleted or deactivated|username no longer exists|USER_PRIVACY_RESTRICTED|USER_IS_BLOCKED|INPUT_USER_DEACTIVATED|USERNAME_NOT_OCCUPIED|Wrong number/i

const ENTITY_HINT =
  /input entity|peer not resolved|could not resolve|Prepare this contact|Prepare contact|group-only|PEER_ID_INVALID|open a 1:1|light group lookup|cold outreach needs/i

const FLOOD_HINT = /PEER_FLOOD|rate-limiting|FLOOD_WAIT|slow down/i

export function classifySendFailure(message: string): Pick<
  SendFailureInfo,
  'retryable' | 'kind' | 'needsPeerWarm' | 'actionHint'
> {
  const text = message.trim()
  if (!text) {
    return {
      retryable: false,
      kind: 'other',
      needsPeerWarm: false,
      actionHint: 'No failure detail available.',
    }
  }
  if (ENTITY_HINT.test(text)) {
    return {
      retryable: true,
      kind: 'entity',
      needsPeerWarm: true,
      actionHint:
        'Cold outreach issue — not privacy. Prepare contact looks up their group identity (message / access hash). Send now unlocks only after that succeeds. Privacy-blocked contacts show a different error.',
    }
  }
  if (FLOOD_HINT.test(text)) {
    return {
      retryable: true,
      kind: 'flood',
      needsPeerWarm: false,
      actionHint:
        'Does not retry on its own. Wait a few minutes for Telegram rate limits, then Send now.',
    }
  }
  if (UNRETRYABLE.test(text)) {
    return {
      retryable: false,
      kind: 'privacy',
      needsPeerWarm: false,
      actionHint:
        'Not fixable from here — composer locked. They must message you first, unblock you, or use another contact.',
    }
  }
  return {
    retryable: true,
    kind: 'other',
    needsPeerWarm: false,
    actionHint: 'Does not retry on its own. Review the error, then Send now to try again.',
  }
}

export function isRetryableSendFailure(message: string): boolean {
  return classifySendFailure(message).retryable
}

/** Active outbound send failure — only while threadLabel is Send failed. */
export function extractSendFailure(
  lead: {
    threadLabel?: Lead['threadLabel'] | string | null
    notes?: Lead['notes'] | null
    telegramAccessHash?: string | null
  } | null | undefined,
): SendFailureInfo | null {
  if (!lead || lead.threadLabel !== 'Send failed') return null
  const notes = [...(lead.notes ?? [])].reverse()
  for (const note of notes) {
    if (note.author !== 'system') continue
    const match = note.text.match(FAILURE_NOTE)
    if (
      !match &&
      !/failed — nothing was delivered/i.test(note.text) &&
      !/failed to send/i.test(note.text)
    ) {
      continue
    }
    const detail = (match?.[1] || note.text)
      .replace(/^First DM failed to send\s*\(/i, '')
      .replace(/\)\.\s*Re-approve[\s\S]*$/i, '')
      .replace(/^[\s.(—-]+/, '')
      .replace(/[).\s]+$/, '')
      .trim()
    const message = (detail || note.text.trim()).slice(0, 420)
    const classified = classifySendFailure(message)
    // Cached peer hash means Prepare already succeeded — Send now may proceed.
    if (classified.needsPeerWarm && lead.telegramAccessHash) {
      return {
        message,
        time: note.time,
        ...classified,
        needsPeerWarm: false,
        actionHint: 'Contact prepared. Send now will retry delivery with the cached Telegram peer.',
      }
    }
    return {
      message,
      time: note.time,
      ...classified,
    }
  }
  const fallback = 'Outbound send failed — nothing was delivered.'
  const classified = classifySendFailure(fallback)
  if (classified.needsPeerWarm && lead.telegramAccessHash) {
    return {
      message: fallback,
      ...classified,
      needsPeerWarm: false,
      actionHint: 'Contact prepared. Send now will retry delivery with the cached Telegram peer.',
    }
  }
  return {
    message: fallback,
    ...classified,
  }
}

'use client'

import { Check, CheckCheck, Film, FileText } from 'lucide-react'
import { classNames } from '@/components/signalroom/ui'
import { stripMediaMarkerPrefix } from '@/lib/inbox/outbound-media'

export type ThreadBubbleMessage = {
  id: string
  sender: string
  text: string
  time: string
  status?: string
  deletedAt?: string
  systemKind?: string
  relatedLeadId?: string
  relatedLeadName?: string
  mediaKind?: 'video' | 'image' | 'audio' | 'document'
  mediaUrl?: string
  mediaFileName?: string
  mediaMimeType?: string
  mediaByteSize?: number
  replyToId?: string
  replyToText?: string
}

/**
 * Inbox chat bubble — width fits content (capped), with delivery status ticks.
 * Media messages render a player/thumbnail so the UI matches WhatsApp/Telegram.
 * Phone-sent (`me`) uses a distinct style from SignalRoom agent sends.
 */
export function ThreadBubble({
  message,
  onOpenRelatedLead,
}: {
  message: ThreadBubbleMessage
  onOpenRelatedLead?: (leadId: string) => void
}) {
  const fromPhone = message.sender === 'me'
  const mine = fromPhone || message.sender === 'agent' || message.sender === 'system'
  const deleted = Boolean(message.deletedAt)
  const quoteText = message.replyToText?.trim()

  if (message.sender === 'system' && !deleted) {
    const clickable = Boolean(message.relatedLeadId && onOpenRelatedLead)
    const chipClass = classNames(
      'inline-flex max-w-[min(28rem,90%)] items-center gap-1.5 rounded-full px-3 py-0.5 text-[10px] font-bold',
      message.systemKind
        ? 'bg-[#eef2ff] text-[#3730a3] dark:bg-[#1e1b4b] dark:text-[#c7d2fe]'
        : 'bg-[#f0fadf] text-[#356e18] dark:bg-[#122818] dark:text-[#86efac]',
      clickable &&
        'cursor-pointer transition-colors hover:opacity-90 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-current',
    )
    const label = (
      <>
        <Check size={11} />
        <span className="opacity-70">System</span>
        <span aria-hidden>·</span>
        {message.text} · {formatTime(message.time)}
      </>
    )
    return (
      <div className="flex justify-center my-1.5">
        {clickable ? (
          <button
            type="button"
            className={chipClass}
            title="Open related thread"
            onClick={() => {
              if (message.relatedLeadId) onOpenRelatedLead?.(message.relatedLeadId)
            }}
          >
            {label}
          </button>
        ) : (
          <span className={chipClass}>{label}</span>
        )}
      </div>
    )
  }

  const caption = displayCaption(message)
  const hasMedia = Boolean(message.mediaKind && message.mediaUrl && !deleted)

  return (
    <div className={classNames('flex flex-col', mine ? 'items-end' : 'items-start')}>
      <div
        className={classNames(
          // w-fit so short copy does not stretch across the pane; hard cap keeps long lines readable.
          'w-fit max-w-[min(26rem,78%)] overflow-hidden text-[12px] leading-relaxed',
          hasMedia ? 'p-1.5' : 'px-3.5 py-2.5',
          mine
            ? 'rounded-2xl rounded-br-[4px] shadow-md'
            : 'rounded-2xl rounded-bl-[4px] border shadow-2xs',
          deleted && 'border border-dashed opacity-50',
          // Phone (WhatsApp app) vs SignalRoom agent — easy to tell apart at a glance.
          !deleted && fromPhone && 'border border-[#25d366]/55 bg-[#0b3d2c] text-[#e8fff2]',
          !deleted &&
            mine &&
            !fromPhone &&
            'bg-[#232323] text-white dark:bg-[#27272f]',
          !deleted &&
            !mine &&
            'border-[var(--border)] bg-white text-[var(--ink)] dark:border-[#26262b] dark:bg-[#161619] dark:text-zinc-200',
          deleted && mine && 'border-[var(--ink)]/25 bg-[var(--ink)]/5 dark:border-white/20',
          deleted && !mine && 'border-[var(--border)] bg-transparent',
        )}
      >
        {quoteText ? (
          <div
            className={classNames(
              'mb-1.5 border-l-2 px-2 py-1 text-[10px] leading-snug opacity-90',
              fromPhone
                ? 'border-[#25d366] bg-black/20'
                : mine
                  ? 'border-white/40 bg-white/10'
                  : 'border-[var(--ink)]/30 bg-black/[0.04] dark:border-white/25 dark:bg-white/5',
            )}
          >
            <p className="font-bold tracking-wide opacity-70">Replying to</p>
            <p className="line-clamp-3 whitespace-pre-wrap break-words">{quoteText}</p>
          </div>
        ) : null}
        {hasMedia ? (
          <div className="space-y-1.5">
            <MediaBody message={message} mine={mine} />
            {caption ? (
              <p
                className={classNames(
                  'whitespace-pre-wrap break-words px-2 pb-1.5 pt-0.5',
                  deleted && 'line-through decoration-[0.5px]',
                )}
              >
                {caption}
              </p>
            ) : null}
          </div>
        ) : (
          <p
            className={classNames(
              'whitespace-pre-wrap break-words',
              deleted && 'line-through decoration-[0.5px]',
            )}
          >
            {message.text}
          </p>
        )}
      </div>
      <div className="mt-1 flex items-center gap-1.5 px-1 text-[10px] text-[var(--muted)]">
        <span>{formatTime(message.time)}</span>
        {fromPhone && !deleted ? (
          <span className="font-semibold text-[#128c7e]" title="Sent from your WhatsApp phone">
            Phone
          </span>
        ) : null}
        {deleted ? <span>Removed on WhatsApp</span> : null}
        {!deleted && mine ? <DeliveryTicks status={message.status} /> : null}
      </div>
    </div>
  )
}

function MediaBody({ message, mine }: { message: ThreadBubbleMessage; mine: boolean }) {
  const url = message.mediaUrl!
  const kind = message.mediaKind!

  if (kind === 'video') {
    return (
      <video
        controls
        preload="metadata"
        playsInline
        className="max-h-72 w-full min-w-[220px] rounded-xl bg-black object-contain"
        src={url}
      >
        <a href={url} target="_blank" rel="noreferrer" className="underline">
          Open video
        </a>
      </video>
    )
  }

  if (kind === 'image') {
    return (
      // eslint-disable-next-line @next/next/no-img-element -- remote channel media URLs
      <img
        src={url}
        alt={message.mediaFileName || 'Image'}
        className="max-h-72 w-full min-w-[180px] rounded-xl object-contain"
      />
    )
  }

  return (
    <a
      href={url}
      target="_blank"
      rel="noreferrer"
      className={classNames(
        'flex items-center gap-2 rounded-xl px-3 py-2.5 text-[11px] font-bold',
        mine ? 'bg-white/10' : 'bg-black/5 dark:bg-white/5',
      )}
    >
      {kind === 'audio' ? <Film size={14} /> : <FileText size={14} />}
      <span className="truncate">{message.mediaFileName || kind}</span>
      {typeof message.mediaByteSize === 'number' && message.mediaByteSize > 0 ? (
        <span className="shrink-0 opacity-70">{formatBytes(message.mediaByteSize)}</span>
      ) : null}
    </a>
  )
}

/** Drop legacy “[Video] ” prefix once we have a real media attachment. */
function displayCaption(message: ThreadBubbleMessage): string {
  const raw = message.text.trim()
  if (!message.mediaUrl) return raw
  return stripMediaMarkerPrefix(raw)
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

function DeliveryTicks({ status }: { status?: string }) {
  if (status === 'failed') {
    return <span className="font-semibold text-red-500">Failed</span>
  }
  if (status === 'queued' || status === 'sending') {
    return <span className="font-semibold">Sending…</span>
  }
  if (status === 'read') {
    return (
      <span className="inline-flex items-center text-[#3b82f6]" title="Read">
        <CheckCheck size={13} />
      </span>
    )
  }
  if (status === 'delivered') {
    return (
      <span className="inline-flex items-center" title="Delivered">
        <CheckCheck size={13} />
      </span>
    )
  }
  // API accepted the send — not the same as “visible on their phone” until delivered/read webhooks.
  return (
    <span className="inline-flex items-center gap-1" title="Accepted by channel — waiting for delivered/read">
      <Check size={13} />
      <span>Sent</span>
    </span>
  )
}

function formatTime(value: string): string {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value
  return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
}

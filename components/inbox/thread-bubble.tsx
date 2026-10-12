'use client'

import { Check, CheckCheck } from 'lucide-react'
import { classNames } from '@/components/signalroom/ui'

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
}

/**
 * Inbox chat bubble — width fits content (capped), with delivery status ticks.
 */
export function ThreadBubble({
  message,
  onOpenRelatedLead,
}: {
  message: ThreadBubbleMessage
  onOpenRelatedLead?: (leadId: string) => void
}) {
  const mine = message.sender === 'me' || message.sender === 'agent' || message.sender === 'system'
  const deleted = Boolean(message.deletedAt)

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

  return (
    <div className={classNames('flex flex-col', mine ? 'items-end' : 'items-start')}>
      <div
        className={classNames(
          // w-fit so short copy does not stretch across the pane; hard cap keeps long lines readable.
          'w-fit max-w-[min(26rem,78%)] px-3.5 py-2.5 text-[12px] leading-relaxed',
          mine
            ? 'rounded-2xl rounded-br-[4px] shadow-md'
            : 'rounded-2xl rounded-bl-[4px] border shadow-2xs',
          deleted && 'border border-dashed opacity-50',
          !deleted && mine && 'bg-[#232323] text-white dark:bg-[#27272f]',
          !deleted &&
            !mine &&
            'border-[var(--border)] bg-white text-[var(--ink)] dark:border-[#26262b] dark:bg-[#161619] dark:text-zinc-200',
          deleted && mine && 'border-[var(--ink)]/25 bg-[var(--ink)]/5 dark:border-white/20',
          deleted && !mine && 'border-[var(--border)] bg-transparent',
        )}
      >
        <p
          className={classNames(
            'whitespace-pre-wrap break-words',
            deleted && 'line-through decoration-[0.5px]',
          )}
        >
          {message.text}
        </p>
      </div>
      <div className="mt-1 flex items-center gap-1.5 px-1 text-[10px] text-[var(--muted)]">
        <span>{formatTime(message.time)}</span>
        {deleted ? <span>Removed on WhatsApp</span> : null}
        {!deleted && mine ? <DeliveryTicks status={message.status} /> : null}
      </div>
    </div>
  )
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

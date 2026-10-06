import { classNames } from '@/components/signalroom/ui'

export type ThreadBubbleMessage = {
  id: string
  sender: string
  text: string
  time: string
  status?: string
  deletedAt?: string
}

export function ThreadBubble({ message }: { message: ThreadBubbleMessage }) {
  const mine = message.sender === 'me' || message.sender === 'agent' || message.sender === 'system'
  const deleted = Boolean(message.deletedAt)
  return (
    <div className={classNames('flex', mine ? 'justify-end' : 'justify-start')}>
      <div
        className={classNames(
          'max-w-[80%] rounded-2xl px-3 py-2 text-[12px] leading-5',
          deleted && 'border border-dashed opacity-40',
          !deleted && mine && 'bg-[var(--ink)] text-white dark:bg-white dark:text-[#111114]',
          !deleted && !mine && 'border border-[var(--border)] bg-white dark:border-[#222226] dark:bg-[#1c1c20]',
          deleted && mine && 'border-[var(--ink)]/25 bg-[var(--ink)]/5 dark:border-white/20',
          deleted && !mine && 'border-[var(--border)] bg-transparent',
        )}
      >
        <p className={classNames('whitespace-pre-wrap', deleted && 'line-through decoration-[0.5px]')}>
          {message.text}
        </p>
        <p className="mt-1 flex items-center gap-2 text-[10px] text-[var(--muted)]">
          <span>{formatTime(message.time)}</span>
          {deleted ? <span>Removed on WhatsApp</span> : null}
          {!deleted && mine && message.status ? <span>{statusLabel(message.status)}</span> : null}
        </p>
      </div>
    </div>
  )
}

function formatTime(value: string): string {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value
  return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
}

function statusLabel(status: string): string {
  if (status === 'read') return 'Read'
  if (status === 'delivered') return 'Delivered'
  if (status === 'failed') return 'Failed'
  if (status === 'queued' || status === 'sending') return 'Sending'
  return 'Sent'
}

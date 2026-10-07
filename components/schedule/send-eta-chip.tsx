'use client'

import { Clock } from 'lucide-react'
import { classNames } from '@/components/signalroom/ui'
import { formatSendEta, type SendEtaKind } from '@/lib/schedule/format-send-eta'

const KIND_CLASS: Record<SendEtaKind, string> = {
  future:
    'bg-[#e1f5fe] text-[#0277bd] dark:bg-sky-950/40 dark:text-sky-300',
  due: 'bg-[#fff3d6] text-[#9a3412] dark:bg-[#3a2a10] dark:text-[#fdba74]',
  invalid:
    'bg-[var(--border)]/40 text-[var(--muted)] dark:bg-[#222226] dark:text-[var(--muted)]',
}

export function SendEtaChip({
  scheduledAt,
  now,
  className,
}: {
  scheduledAt: string
  now?: Date
  className?: string
}) {
  const eta = formatSendEta(scheduledAt, now)
  return (
    <span
      title={eta.absolute}
      className={classNames(
        'inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[9px] font-black',
        KIND_CLASS[eta.kind],
        className,
      )}
    >
      <Clock size={9} />
      {eta.shortLabel}
    </span>
  )
}

export function SendEtaLine({
  scheduledAt,
  now,
  className,
}: {
  scheduledAt: string
  now?: Date
  className?: string
}) {
  const eta = formatSendEta(scheduledAt, now)
  return (
    <p
      title={eta.absolute}
      className={classNames(
        'text-[10px] font-bold',
        eta.kind === 'due'
          ? 'text-[#9a3412] dark:text-[#fdba74]'
          : 'text-[#0277bd] dark:text-sky-300',
        className,
      )}
    >
      {eta.label}
    </p>
  )
}

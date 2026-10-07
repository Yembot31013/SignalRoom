import type { ReactNode } from 'react'
import { classNames } from '@/components/signalroom/ui'

export function EmptyState({
  icon,
  title,
  body,
  hint,
  accent = 'neutral',
  className,
  compact = false,
}: {
  icon: ReactNode
  title: string
  body: string
  hint?: string
  accent?: 'neutral' | 'warm' | 'mind'
  className?: string
  compact?: boolean
}) {
  return (
    <div
      className={classNames(
        'flex flex-col items-center text-center',
        compact ? 'px-4 py-8' : 'px-5 py-12',
        className,
      )}
    >
      <span
        className={classNames(
          'mb-3 flex items-center justify-center rounded-2xl',
          compact ? 'size-10' : 'size-12',
          accent === 'mind' && 'bg-[color-mix(in_srgb,#f48a5b_18%,transparent)] text-[#f48a5b]',
          accent === 'warm' &&
            'bg-[color-mix(in_srgb,var(--yellow)_28%,transparent)] text-[var(--ink)] dark:text-[#f0f0f2]',
          accent === 'neutral' &&
            'bg-[color-mix(in_srgb,var(--ink)_6%,transparent)] text-[var(--muted)] dark:bg-[color-mix(in_srgb,#fff_8%,transparent)] dark:text-[#c8c8ce]',
        )}
        aria-hidden
      >
        {icon}
      </span>
      <p
        className={classNames(
          'font-black text-[var(--ink)] dark:text-white',
          compact ? 'text-xs' : 'text-sm',
        )}
      >
        {title}
      </p>
      <p
        className={classNames(
          'mt-1.5 max-w-[18rem] leading-relaxed text-[var(--muted)]',
          compact ? 'text-[11px]' : 'text-xs',
        )}
      >
        {body}
      </p>
      {hint ? (
        <p className="mt-3 rounded-full bg-[#faf6ee] px-3 py-1 text-[10px] font-semibold text-[var(--muted)] dark:bg-[#1c1c22]">
          {hint}
        </p>
      ) : null}
    </div>
  )
}

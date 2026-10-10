'use client'

import { cn } from '@/lib/utils'

type SwitchProps = {
  checked: boolean
  onCheckedChange: (checked: boolean) => void
  label: string
  description?: string
  className?: string
  /** Dark-surface variant (wizard overlays). Default matches page cards (light + dark). */
  tone?: 'surface' | 'overlay'
}

export function Switch({
  checked,
  onCheckedChange,
  label,
  description,
  className,
  tone = 'surface',
}: SwitchProps) {
  const shell =
    tone === 'overlay'
      ? 'border-white/10 bg-white/[0.04]'
      : 'border-[var(--border)] bg-white shadow-2xs dark:border-[#242429] dark:bg-[#161619]'

  const title =
    tone === 'overlay'
      ? 'text-sm font-bold text-white'
      : 'text-xs font-black text-[var(--ink)] dark:text-white'

  const hint =
    tone === 'overlay'
      ? 'text-[11px] text-white/45'
      : 'text-[11px] leading-snug text-[var(--muted)] dark:text-[#8c8c9a]'

  const trackOff = tone === 'overlay' ? 'bg-white/15' : 'bg-[#e5dfd4] dark:bg-white/15'
  const trackOn =
    tone === 'overlay' ? 'bg-[#ffc93c]' : 'bg-[var(--yellow)] dark:bg-[#ffc93c]'
  const thumb = tone === 'overlay' ? 'bg-[#111114]' : 'bg-white shadow-sm dark:bg-[#111114]'

  return (
    <div
      className={cn(
        'flex items-center justify-between gap-4 rounded-xl border px-4 py-3.5',
        shell,
        className,
      )}
    >
      <div className="min-w-0">
        <p className={title}>{label}</p>
        {description ? <p className={cn('mt-0.5', hint)}>{description}</p> : null}
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        onClick={() => onCheckedChange(!checked)}
        className={cn(
          'relative h-7 w-12 shrink-0 rounded-full transition-colors',
          checked ? trackOn : trackOff,
        )}
      >
        <span
          className={cn(
            'absolute top-0.5 size-6 rounded-full transition-[left]',
            thumb,
            checked ? 'left-5' : 'left-0.5',
          )}
        />
      </button>
    </div>
  )
}

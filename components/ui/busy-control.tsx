'use client'

import type { ButtonHTMLAttributes } from 'react'
import { Loader2 } from 'lucide-react'
import { cn } from '@/lib/utils'

type ActionButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  busy?: boolean
}

export function ActionButton({
  busy = false,
  className,
  disabled,
  children,
  type = 'button',
  ...props
}: ActionButtonProps) {
  return (
    <button
      type={type}
      disabled={disabled || busy}
      aria-busy={busy}
      className={cn(
        'inline-flex items-center justify-center gap-1.5 transition disabled:opacity-50',
        className,
      )}
      {...props}
    >
      {busy ? <Loader2 size={14} className="shrink-0 animate-spin" aria-hidden /> : null}
      {children}
    </button>
  )
}

type IconActionProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  busy?: boolean
  label: string
}

export function IconAction({
  busy = false,
  label,
  className,
  disabled,
  children,
  type = 'button',
  ...props
}: IconActionProps) {
  return (
    <button
      type={type}
      aria-label={busy ? `${label} — working` : label}
      disabled={disabled || busy}
      aria-busy={busy}
      className={cn(
        'inline-flex size-7 items-center justify-center rounded-lg transition disabled:opacity-50',
        className,
      )}
      {...props}
    >
      {busy ? <Loader2 size={12} className="animate-spin" aria-hidden /> : children}
    </button>
  )
}

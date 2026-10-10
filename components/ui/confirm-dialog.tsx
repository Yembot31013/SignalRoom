'use client'

import { useEffect } from 'react'
import { createPortal } from 'react-dom'
import { ActionButton } from '@/components/ui/busy-control'

export type ConfirmDialogProps = {
  open: boolean
  title: string
  description: string
  confirmLabel?: string
  cancelLabel?: string
  tone?: 'danger' | 'neutral'
  busy?: boolean
  error?: string | null
  onCancel: () => void
  onConfirm: () => void
}

export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  tone = 'neutral',
  busy = false,
  error = null,
  onCancel,
  onConfirm,
}: ConfirmDialogProps) {
  useEffect(() => {
    if (!open) return
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !busy) onCancel()
    }
    window.addEventListener('keydown', onKey)
    const previous = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      window.removeEventListener('keydown', onKey)
      document.body.style.overflow = previous
    }
  }, [open, busy, onCancel])

  if (!open || typeof document === 'undefined') return null

  return createPortal(
    <div className="fixed inset-0 z-[80] flex items-center justify-center p-4">
      <button
        type="button"
        aria-label="Close dialog"
        className="absolute inset-0 bg-[#111114]/55 backdrop-blur-[2px]"
        disabled={busy}
        onClick={() => {
          if (!busy) onCancel()
        }}
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="confirm-dialog-title"
        aria-describedby="confirm-dialog-copy"
        className="relative z-10 w-full max-w-[360px] rounded-2xl border border-[var(--border)] bg-[#fffdf8] p-5 shadow-2xl dark:border-[#2a2a32] dark:bg-[#161619]"
      >
        <h2 id="confirm-dialog-title" className="text-sm font-black text-[var(--ink)] dark:text-white">
          {title}
        </h2>
        <p id="confirm-dialog-copy" className="mt-2 text-xs leading-relaxed text-[var(--muted)]">
          {description}
        </p>
        {error ? <p className="mt-2 text-xs text-red-600">{error}</p> : null}
        <div className="mt-5 flex items-center justify-end gap-2">
          <ActionButton
            disabled={busy}
            onClick={onCancel}
            className="rounded-full px-3.5 py-1.5 text-xs font-bold text-[var(--muted)] hover:bg-black/5 dark:hover:bg-white/5"
          >
            {cancelLabel}
          </ActionButton>
          <ActionButton
            busy={busy}
            onClick={(event) => {
              event.preventDefault()
              event.stopPropagation()
              if (busy) return
              onConfirm()
            }}
            className={
              tone === 'danger'
                ? 'rounded-full bg-red-600 px-3.5 py-1.5 text-xs font-black text-white hover:bg-red-700'
                : 'rounded-full bg-[var(--ink)] px-3.5 py-1.5 text-xs font-black text-white dark:bg-white dark:text-[#111114]'
            }
          >
            {confirmLabel}
          </ActionButton>
        </div>
      </div>
    </div>,
    document.body,
  )
}

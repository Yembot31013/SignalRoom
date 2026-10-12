'use client'

import {
  Calendar,
  FileText,
  Info,
  Link2,
  MessageSquareText,
  Radio,
  Search,
  SendHorizontal,
  Shield,
  Sparkles,
  UserRound,
  Users,
  X,
} from 'lucide-react'
import { useEffect, useId } from 'react'
import { createPortal } from 'react-dom'
import type { DeedDetailView, DeedFactIcon } from '@/lib/agent/deed-detail'
import { classNames } from '@/components/signalroom/ui'

const ICONS: Record<DeedFactIcon, typeof Users> = {
  users: Users,
  messages: MessageSquareText,
  pulse: Radio,
  user: UserRound,
  file: FileText,
  search: Search,
  send: SendHorizontal,
  info: Info,
  calendar: Calendar,
  shield: Shield,
  spark: Sparkles,
  link: Link2,
}

export function ToolDeedModal({
  open,
  detail,
  onClose,
}: {
  open: boolean
  detail: DeedDetailView
  onClose: () => void
}) {
  const titleId = useId()

  useEffect(() => {
    if (!open) return
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    const previous = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      window.removeEventListener('keydown', onKey)
      document.body.style.overflow = previous
    }
  }, [open, onClose])

  if (!open || typeof document === 'undefined') return null

  return createPortal(
    <div className="fixed inset-0 z-[80] flex items-end justify-center p-3 sm:items-center sm:p-4">
      <button
        type="button"
        aria-label="Close details"
        className="absolute inset-0 bg-[#111114]/55 backdrop-blur-[2px]"
        onClick={onClose}
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="agent-deed-modal relative z-10 flex max-h-[min(88vh,640px)] w-full max-w-[420px] flex-col overflow-hidden rounded-2xl border border-[var(--border)] bg-[#fffdf8] shadow-2xl dark:border-[#2a2a32] dark:bg-[#161619]"
      >
        <header className="flex shrink-0 items-start gap-3 border-b border-[var(--border)] px-4 py-3.5 dark:border-[#2a2a32]">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 id={titleId} className="text-sm font-black text-[var(--ink)] dark:text-white">
                {detail.title}
              </h2>
              <span
                className={classNames(
                  'rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide',
                  detail.phase === 'done' && 'bg-[color-mix(in_srgb,var(--green)_28%,transparent)] text-[var(--ink)] dark:text-[#d8f5c8]',
                  detail.phase === 'running' && 'bg-[color-mix(in_srgb,var(--yellow)_35%,transparent)] text-[var(--ink)]',
                  detail.phase === 'error' && 'bg-red-100 text-red-700 dark:bg-red-950/50 dark:text-red-200',
                )}
              >
                {detail.statusLabel}
              </span>
            </div>
            <p className="mt-1 text-xs leading-relaxed text-[var(--muted)]">{detail.subtitle}</p>
            {detail.why ? (
              <p className="mt-2 text-[11px] text-[var(--muted)]">
                Why: <span className="font-semibold text-[var(--ink)] dark:text-[#e8e8ea]">{detail.why}</span>
              </p>
            ) : null}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex size-8 shrink-0 items-center justify-center rounded-full text-[var(--muted)] hover:bg-black/5 dark:hover:bg-white/5"
            aria-label="Close"
          >
            <X size={16} />
          </button>
        </header>

        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain px-4 py-4 custom-scrollbar">
          {detail.facts.length > 0 ? (
            <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {detail.facts.map((row, index) => {
                const Icon = ICONS[row.icon]
                return (
                  <li
                    key={`${row.label}-${index}`}
                    className="flex items-start gap-2.5 rounded-xl border border-[var(--border)] bg-white/70 px-3 py-2.5 dark:border-[#2a2a32] dark:bg-[#1c1c20]"
                  >
                    <span className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-full bg-[color-mix(in_srgb,var(--yellow)_22%,transparent)] text-[var(--ink)] dark:text-[#f5f5f5]">
                      <Icon size={14} strokeWidth={2.25} aria-hidden />
                    </span>
                    <span className="min-w-0">
                      <span className="block text-[10px] font-bold uppercase tracking-wide text-[var(--muted)]">
                        {row.label}
                      </span>
                      <span className="mt-0.5 block text-xs font-semibold leading-snug text-[var(--ink)] dark:text-[#f0f0f2]">
                        {row.value}
                      </span>
                    </span>
                  </li>
                )
              })}
            </ul>
          ) : null}

          {detail.note ? (
            <p className="rounded-xl bg-[color-mix(in_srgb,var(--yellow)_14%,transparent)] px-3 py-2.5 text-xs leading-relaxed text-[var(--ink)] dark:text-[#f0f0f2]">
              {detail.note}
            </p>
          ) : null}

          {detail.sections.map((section) => (
            <section key={section.title} className="space-y-2">
              <h3 className="text-[10px] font-bold uppercase tracking-wide text-[var(--muted)]">
                {section.title}
              </h3>
              <ul className="space-y-2">
                {section.items.map((item, index) => (
                  <li
                    key={`${section.title}-${index}`}
                    className="rounded-xl border border-[var(--border)] bg-white/70 px-3 py-2.5 dark:border-[#2a2a32] dark:bg-[#1c1c20]"
                  >
                    <p className="text-xs font-semibold leading-snug text-[var(--ink)] dark:text-[#f0f0f2]">
                      {item.title}
                    </p>
                    {item.body ? (
                      <p className="mt-1 text-[11px] leading-relaxed text-[var(--muted)]">{item.body}</p>
                    ) : null}
                    {item.meta ? (
                      <p className="mt-1.5 text-[10px] font-bold uppercase tracking-wide text-[var(--muted)]">
                        {item.meta}
                      </p>
                    ) : null}
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      </div>
    </div>,
    document.body,
  )
}

'use client'

import { useEffect, useRef, useState } from 'react'
import { AlertCircle, Calendar, ChevronDown, Clock, Flame, Tag } from 'lucide-react'
import { classNames } from '@/components/signalroom/ui'
import { readApiEnvelope } from '@/lib/http/envelope'
import { SEMANTIC_LABELS } from '@/lib/inbox/thread-labels'
import type { ThreadLabel } from '@/lib/schemas'

/** Operator-facing labels only — pipeline Needs reply / Got reply / Sent come from inboxStatus. */
const LABELS: ThreadLabel[] = [...SEMANTIC_LABELS]

export function ThreadLabelPill({ label }: { label?: string | null }) {
  if (!label) return null
  if (label === 'Hot') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-[#ffe8d9] px-2 py-0.5 text-[9px] font-black text-[#c2410c] dark:bg-[#331c10] dark:text-[#fb923c]">
        <Flame size={10} /> Hot
      </span>
    )
  }
  if (label === 'Interested') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-[#fff4c9] px-2 py-0.5 text-[9px] font-black text-[#92400e] dark:bg-[#332608] dark:text-[#fcd34d]">
        <Flame size={10} /> Interested
      </span>
    )
  }
  if (label === 'Reply scheduled') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-[#f1ebff] px-2 py-0.5 text-[9px] font-black text-[#673ab7] dark:bg-[#281a42] dark:text-[#c4b5fd]">
        <Clock size={10} /> Reply scheduled
      </span>
    )
  }
  if (label === 'Demo Booked') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-[#e8f8e8] px-2 py-0.5 text-[9px] font-black text-[#2e7d32] dark:bg-[#122e18] dark:text-[#4ade80]">
        <Calendar size={10} /> Demo Booked
      </span>
    )
  }
  if (label === 'Wrong number') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-[#fee2e2] px-2 py-0.5 text-[9px] font-black text-[#b91c1c] dark:bg-[#3f1515] dark:text-[#fca5a5]">
        <Tag size={10} /> Wrong number
      </span>
    )
  }
  if (label === 'Send failed') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-[#fee2e2] px-2 py-0.5 text-[9px] font-black text-[#b91c1c] dark:bg-[#3f1515] dark:text-[#fca5a5]">
        <AlertCircle size={10} /> Send failed
      </span>
    )
  }
  if (label === 'Needs reply') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-[#e8f1ff] px-2 py-0.5 text-[9px] font-black text-[#1d4ed8] dark:bg-[#152238] dark:text-[#93c5fd]">
        <Tag size={10} /> Needs reply
      </span>
    )
  }
  if (label === 'Got reply') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-[#e8f8e8] px-2 py-0.5 text-[9px] font-black text-[#15803d] dark:bg-[#122e18] dark:text-[#4ade80]">
        <Tag size={10} /> Got reply
      </span>
    )
  }
  if (label === 'Sent') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-[#fff4c9] px-2 py-0.5 text-[9px] font-black text-[#92400e] dark:bg-[#332608] dark:text-[#fcd34d]">
        <Tag size={10} /> Sent
      </span>
    )
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-[#f4eee3] px-2 py-0.5 text-[9px] font-black text-[var(--ink)] dark:bg-[#242429] dark:text-zinc-300">
      <Tag size={10} /> {label}
    </span>
  )
}

export function ThreadLabelMenu({
  leadId,
  value,
  onChanged,
}: {
  leadId: string
  value?: string | null
  onChanged?: (label: ThreadLabel) => void
}) {
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const rootRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    function onDoc(event: MouseEvent) {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', onDoc)
    return () => document.removeEventListener('mousedown', onDoc)
  }, [open])

  async function pick(label: ThreadLabel) {
    if (busy) return
    setBusy(true)
    try {
      const response = await fetch(`/api/leads/${leadId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          threadLabel: label,
          flaggedAsHot: label === 'Hot',
        }),
      })
      const envelope = readApiEnvelope(await response.json())
      if (!response.ok || !envelope?.success) {
        throw new Error(envelope?.error ?? 'Could not update label.')
      }
      onChanged?.(label)
      setOpen(false)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="relative" ref={rootRef}>
      <button
        type="button"
        disabled={busy}
        onClick={() => setOpen((current) => !current)}
        className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border)] bg-white px-3 py-1.5 text-[11px] font-bold dark:border-[#2a2a30] dark:bg-[#161619]"
      >
        <ThreadLabelPill label={value || 'Needs reply'} />
        <ChevronDown size={12} className="text-[var(--muted)]" />
      </button>
      {open ? (
        <div className="absolute right-0 z-30 mt-1 w-44 overflow-hidden rounded-xl border border-[var(--border)] bg-white p-1.5 shadow-xl dark:border-[#2a2a30] dark:bg-[#161619]">
          {LABELS.map((label) => (
            <button
              key={label}
              type="button"
              onClick={() => void pick(label)}
              className={classNames(
                'flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-xs font-bold',
                value === label
                  ? 'bg-[#fff4c9] text-[var(--ink)] dark:bg-[#282010] dark:text-[#ffc93c]'
                  : 'hover:bg-[#fffaf0] dark:hover:bg-[#202026]',
              )}
            >
              <span>{label}</span>
              {value === label ? <span className="text-[10px]">✓</span> : null}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  )
}

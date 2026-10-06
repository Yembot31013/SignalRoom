'use client'

import Link from 'next/link'
import { CalendarClock } from 'lucide-react'
import { Shell } from '@/components/signalroom/shell'

export default function SchedulePage() {
  return (
    <Shell>
      <div className="flex h-full flex-col overflow-y-auto">
        <header className="border-b border-[var(--border)] px-6 py-5 dark:border-[#222226]">
          <p className="status-label text-[10px] text-[var(--muted)]">Setup</p>
          <h1 className="mt-1 text-2xl font-black tracking-tight">Sending schedule</h1>
          <p className="mt-1 text-xs text-[var(--muted)]">
            Quiet hours and send windows — configured per workspace when outreach goes live.
          </p>
        </header>
        <div className="mx-auto w-full max-w-lg px-6 py-12 text-center">
          <div className="mx-auto flex size-12 items-center justify-center rounded-full bg-[#fff3d6] dark:bg-[#242428]">
            <CalendarClock size={18} />
          </div>
          <p className="mt-4 text-sm font-black">No schedule configured yet</p>
          <p className="mt-1 text-xs text-[var(--muted)]">
            Defaults follow your channel plan rate limits. Custom windows land with outbound sends.
          </p>
          <Link
            href="/docs"
            className="mt-4 inline-block text-xs font-bold underline-offset-2 hover:underline"
          >
            Review project docs
          </Link>
        </div>
      </div>
    </Shell>
  )
}

'use client'

import React from 'react'
import { Shell } from '@/components/signalroom/shell'
import { CalendarClock, Check, Globe } from 'lucide-react'

const scheduleRows = [
  {
    country: 'Nigeria',
    days: 'Mon · Tue · Wed · Thu · Fri · Sun',
    hours: '8:00 AM – 5:00 PM',
    timezone: 'WAT (GMT+1)',
    badge: 'Primary Market',
  },
  {
    country: 'United Arab Emirates',
    days: 'Mon · Tue · Wed · Thu · Sun',
    hours: '8:00 AM – 4:00 PM',
    timezone: 'GST (GMT+4)',
    badge: 'Active',
  },
  {
    country: 'Qatar',
    days: 'Mon · Tue · Wed · Thu · Sun',
    hours: '8:00 AM – 4:00 PM',
    timezone: 'AST (GMT+3)',
    badge: 'Active',
  },
  {
    country: 'Other countries',
    days: 'Mon · Tue · Wed · Thu · Fri · Sun',
    hours: '8:00 AM – 8:00 PM',
    timezone: 'Local Timezone',
    badge: 'Standard',
  },
]

export default function SchedulePage() {
  return (
    <Shell>
      <div className="flex h-full w-full min-h-0 min-w-0 flex-1 flex-col overflow-y-auto bg-[#fffdf8] dark:bg-[#0c0c0e] p-6 lg:p-10 custom-scrollbar text-[var(--ink)] dark:text-[#f4f4f6]">
        <div className="mx-auto w-full max-w-[960px] space-y-6">
          {/* Header */}
          <div className="border-b border-[var(--border)] dark:border-[#222226] pb-5">
            <span className="status-label text-[10px] text-[var(--muted)] dark:text-[#8c8c9a]">Setup / Delivery Rules</span>
            <h1 className="mt-1 text-2xl font-black tracking-tight text-[var(--ink)] dark:text-white">
              Sending schedule
            </h1>
            <p className="mt-1 text-xs text-[var(--muted)] dark:text-[#8c8c9a]">
              Configure business delivery windows for automated AI messages. Nothing sends outside working hours or before supervisor verification.
            </p>
          </div>

          {/* Schedule Card */}
          <section className="rounded-xl border border-[var(--border)] dark:border-[#242429] bg-white dark:bg-[#161619] p-6 shadow-2xs space-y-5">
            <div className="flex items-center justify-between border-b border-[var(--border)] dark:border-[#242429] pb-4">
              <div className="flex items-center gap-2.5">
                <div className="flex size-8 items-center justify-center rounded-lg bg-[#fff4df] dark:bg-[#2e2008] text-[#875c0c] dark:text-[#fbbd23]">
                  <CalendarClock size={16} />
                </div>
                <div>
                  <h2 className="text-sm font-extrabold text-[var(--ink)] dark:text-white">Project Defaults</h2>
                  <p className="text-[11px] text-[var(--muted)] dark:text-[#8c8c9a]">Used across all 3 active community listeners</p>
                </div>
              </div>
              <span className="rounded-full bg-[#f0fadf] dark:bg-emerald-950/80 px-2.5 py-0.5 text-[10px] font-bold text-[#327017] dark:text-emerald-400 border border-transparent dark:border-emerald-800/40">
                Smart Timezone Matching Active
              </span>
            </div>

            {/* Table Header */}
            <div className="grid grid-cols-[1.4fr_1.8fr_1fr_.8fr] gap-3 border-b border-[var(--border)] dark:border-[#242429] pb-2.5 text-[10px] font-black uppercase tracking-wider text-[var(--muted)] dark:text-[#8c8c9a]">
              <span>Country / Territory</span>
              <span>Sending Days</span>
              <span>Local Working Hours</span>
              <span>Timezone</span>
            </div>

            {/* Table Rows */}
            <div className="divide-y divide-[#f2ecdf] dark:divide-[#232328]">
              {scheduleRows.map((row) => (
                <div
                  key={row.country}
                  className="grid grid-cols-[1.4fr_1.8fr_1fr_.8fr] gap-3 py-3.5 text-xs items-center hover:bg-[#fffcf7] dark:hover:bg-[#1a1a1f] px-2 rounded-lg transition"
                >
                  <div className="flex items-center gap-2">
                    <span className="font-extrabold text-[var(--ink)] dark:text-white">{row.country}</span>
                    <span className="rounded-full bg-[#f4eee3] dark:bg-[#202026] px-2 py-0.2 text-[9px] font-bold text-[var(--muted)] dark:text-zinc-300">
                      {row.badge}
                    </span>
                  </div>
                  <span className="text-[var(--muted)] dark:text-[#8c8c9a] font-medium">{row.days}</span>
                  <span className="font-semibold text-[var(--ink)] dark:text-zinc-200">{row.hours}</span>
                  <span className="inline-block w-fit rounded-lg bg-[#f4ede2] dark:bg-[#202026] px-2 py-0.5 text-[10px] font-mono font-bold text-[var(--ink)] dark:text-zinc-200">
                    {row.timezone}
                  </span>
                </div>
              ))}
            </div>

            {/* Footer Smart Feature */}
            <div className="flex items-center justify-between rounded-xl bg-[#f0fadf] dark:bg-[#102014] p-4.5 border border-[#d6f0be] dark:border-[#1e3c23]">
              <div>
                <p className="text-xs font-black text-[#225b11] dark:text-emerald-400">Smart Weekend & Holiday Guard</p>
                <p className="mt-0.5 text-[11px] text-[#3e752d] dark:text-emerald-300/80">
                  Automatically holds automated drafts during national holidays and Sunday evenings until the next business morning.
                </p>
              </div>
              <span className="rounded-full bg-[#2e7d32] dark:bg-emerald-600 px-3.5 py-1 text-[10px] font-black text-white shadow-2xs">
                ENABLED
              </span>
            </div>
          </section>
        </div>
      </div>
    </Shell>
  )
}

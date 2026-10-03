'use client'

import React, { useState, useMemo, useEffect } from 'react'
import Link from 'next/link'
import {
  ArrowRight,
  ArrowUpRight,
  ChevronDown,
  ExternalLink,
  FileCode2,
  Flame,
  Info,
  Moon,
  MoreHorizontal,
  PauseCircle,
  PlayCircle,
  Plus,
  Radio,
  Search,
  Sparkles,
  Sun,
  TrendingDown,
  TrendingUp,
  X,
  Zap,
} from 'lucide-react'
import { Shell, useTheme } from '@/components/signalroom/shell'
import { listeners as baseListeners, leads } from '@/components/signalroom/data'
import { WhatsAppIcon, TelegramIcon } from '@/components/signalroom/channel-icons'

// Sparkline Component for clean performance trend curves (just like Explee)
function Sparkline({
  data,
  color = '#673ab7',
  id,
}: {
  data: number[]
  color?: string
  id: string
}) {
  const min = Math.min(...data)
  const max = Math.max(...data)
  const range = max - min || 1
  const width = 160
  const height = 38

  const points = data
    .map((val, i) => {
      const x = (i / (data.length - 1)) * width
      const y = height - ((val - min) / range) * (height - 10) - 5
      return `${x.toFixed(1)},${y.toFixed(1)}`
    })
    .join(' ')

  const lastY = height - ((data[data.length - 1] - min) / range) * (height - 10) - 5

  return (
    <div className="mt-3 w-full">
      <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-10 overflow-visible">
        <defs>
          <linearGradient id={`grad-${id}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={color} stopOpacity="0.25" />
            <stop offset="100%" stopColor={color} stopOpacity="0.0" />
          </linearGradient>
        </defs>
        {/* Gradient under curve */}
        <polygon
          fill={`url(#grad-${id})`}
          points={`0,${height} ${points} ${width},${height}`}
        />
        {/* Clean curve stroke */}
        <polyline
          fill="none"
          stroke={color}
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
          points={points}
        />
        {/* End dot */}
        <circle cx={width} cy={lastY} r="3.5" fill={color} />
      </svg>
      <div className="flex justify-between text-[10px] text-[var(--muted)] dark:text-[#70707c] font-mono mt-1 px-1">
        <span>Sun</span>
        <span>Tue</span>
        <span>Thu</span>
        <span>Sat</span>
      </div>
    </div>
  )
}

// Full listener dataset formatted for the clean Explee-style table
interface ListenerRowData {
  id: string
  slug: string
  name: string
  channel: 'whatsapp' | 'telegram'
  state: 'active' | 'paused' | 'review'
  cadenceText: string
  members: number
  signals: number | null
  sent: number | null
  replyRate: string | null
  interested: number | null
  statusLabel: string | null
  statusCount: number | null
  demosBooked: number | null
}

const allListenersData: ListenerRowData[] = [
  {
    id: 'lagos-founders',
    slug: 'lagos-founders',
    name: 'Lagos Founders',
    channel: 'whatsapp',
    state: 'active',
    cadenceText: '~8 signals/day',
    members: 248,
    signals: 18,
    sent: 14,
    replyRate: '35.7%',
    interested: 3,
    statusLabel: 'Hot',
    statusCount: 3,
    demosBooked: 2,
  },
  {
    id: 'logistics-nigeria',
    slug: 'logistics-nigeria',
    name: 'Logistics Nigeria',
    channel: 'telegram',
    state: 'active',
    cadenceText: '~14 signals/day',
    members: 1240,
    signals: 42,
    sent: 18,
    replyRate: '44.4%',
    interested: 2,
    statusLabel: 'Hot',
    statusCount: 2,
    demosBooked: 1,
  },
  {
    id: 'ecommerce-africa',
    slug: 'ecommerce-africa',
    name: 'Ecommerce Africa',
    channel: 'whatsapp',
    state: 'active',
    cadenceText: '~6 signals/day',
    members: 86,
    signals: 14,
    sent: 8,
    replyRate: '37.5%',
    interested: 1,
    statusLabel: 'Hot',
    statusCount: 1,
    demosBooked: 1,
  },
  {
    id: 'abuja-dispatch',
    slug: 'abuja-dispatch',
    name: 'Abuja Courier & Haulage',
    channel: 'telegram',
    state: 'paused',
    cadenceText: 'Paused',
    members: 410,
    signals: null,
    sent: 0,
    replyRate: '—',
    interested: 0,
    statusLabel: null,
    statusCount: null,
    demosBooked: null,
  },
  {
    id: 'cloud-kitchens-lagos',
    slug: 'cloud-kitchens-lagos',
    name: 'Lagos Cloud Kitchens & QSRs',
    channel: 'whatsapp',
    state: 'review',
    cadenceText: 'pool building',
    members: 175,
    signals: null,
    sent: null,
    replyRate: '—',
    interested: null,
    statusLabel: null,
    statusCount: null,
    demosBooked: null,
  },
  {
    id: 'west-africa-freight',
    slug: 'west-africa-freight',
    name: 'West Africa Freight Network',
    channel: 'telegram',
    state: 'review',
    cadenceText: 'pool building',
    members: 890,
    signals: null,
    sent: null,
    replyRate: '—',
    interested: null,
    statusLabel: null,
    statusCount: null,
    demosBooked: null,
  },
]

export default function DashboardPage() {
  const [selectedFilter, setSelectedFilter] = useState<'all' | 'active' | 'paused'>('all')
  const [timeRange, setTimeRange] = useState<'7d' | '14d' | '30d'>('7d')
  const [isAutoListening, setIsAutoListening] = useState(true)
  const [allPaused, setAllPaused] = useState(false)
  const [showAllActivity, setShowAllActivity] = useState(false)
  const [filterDropdownOpen, setFilterDropdownOpen] = useState(false)
  const [timeDropdownOpen, setTimeDropdownOpen] = useState(false)
  const [newListenerModalOpen, setNewListenerModalOpen] = useState(false)
  const { isDark, toggleTheme } = useTheme()

  // Quick listener creation state
  const [newGroupName, setNewGroupName] = useState('')
  const [newChannel, setNewChannel] = useState<'whatsapp' | 'telegram'>('whatsapp')

  // Filter listeners
  const filteredListeners = useMemo(() => {
    return allListenersData.filter((l) => {
      if (selectedFilter === 'all') return true
      if (selectedFilter === 'active') return l.state === 'active'
      if (selectedFilter === 'paused') return l.state === 'paused' || l.state === 'review'
      return true
    })
  }, [selectedFilter])

  const totalMembers = allListenersData.reduce((acc, l) => acc + l.members, 0)
  const hotLeadsCount = leads.filter((l) => l.threadLabel === 'Hot' || l.flaggedAsHot).length

  return (
    <Shell>
      <div className="flex h-full w-full min-h-0 min-w-0 flex-1 flex-col overflow-y-auto bg-[#fffdf8] dark:bg-[#0c0c0e] custom-scrollbar text-[var(--ink)] dark:text-[#f4f4f6]">
        {/* Top Header Strip */}
        <header className="shrink-0 border-b border-[var(--border)] dark:border-[#222226] bg-white/80 dark:bg-[#111114]/90 px-6 py-4 lg:px-8 backdrop-blur-md">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <span className="status-label text-[10px] text-[var(--muted)] dark:text-[#8c8c9a]">
                business.kiloapp.org
              </span>
              <span className="text-gray-300 dark:text-zinc-700">/</span>
              <h1 className="text-sm font-black tracking-tight text-[var(--ink)] dark:text-white">
                Dashboard Overview
              </h1>
            </div>

            <div className="flex items-center gap-2">
              {/* Quick Header Dark/Light Switcher */}
              <button
                type="button"
                onClick={toggleTheme}
                className="flex items-center gap-1.5 rounded-full border border-[var(--border)] dark:border-[#2a2a32] bg-white dark:bg-[#18181c] px-3 py-1.5 text-xs font-bold text-[var(--ink)] dark:text-white shadow-2xs hover:bg-[#fff9eb] dark:hover:bg-[#22222a] transition"
                title="Toggle Light / Dark mode"
              >
                {isDark ? (
                  <>
                    <Moon size={13} className="text-purple-400" />
                    <span>Dark</span>
                  </>
                ) : (
                  <>
                    <Sun size={13} className="text-amber-500" />
                    <span>Light</span>
                  </>
                )}
              </button>

              <Link
                href="/docs"
                className="flex items-center gap-1.5 rounded-full border border-[var(--border)] dark:border-[#2a2a32] bg-white dark:bg-[#18181c] px-3.5 py-1.5 text-xs font-bold text-[var(--ink)] dark:text-white shadow-2xs hover:bg-[#fff9eb] dark:hover:bg-[#22222a] transition"
              >
                <FileCode2 size={13} />
                <span>Project docs</span>
              </Link>

              <Link
                href="/inbox"
                className="flex items-center gap-1.5 rounded-full bg-[var(--ink)] dark:bg-white px-4 py-1.5 text-xs font-black text-white dark:text-[#111114] hover:bg-black dark:hover:bg-zinc-200 shadow-xs transition"
              >
                <span>Open Inbox ({hotLeadsCount} Hot)</span>
                <ArrowRight size={12} />
              </Link>
            </div>
          </div>
        </header>

        {/* Main Content Area */}
        <div className="mx-auto w-full max-w-[1240px] p-6 lg:p-8 space-y-6">
          {/* ======================================================== */}
          {/* PERFORMANCE HEADER & DROPDOWN FILTERS */}
          {/* ======================================================== */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-[11px] font-black uppercase tracking-wider text-[var(--muted)] dark:text-[#8c8c9a]">
                PERFORMANCE
              </p>
            </div>

            <div className="flex items-center gap-2">
              {/* Filter Dropdown */}
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setFilterDropdownOpen(!filterDropdownOpen)}
                  className="flex items-center gap-1.5 rounded-lg border border-[var(--border)] dark:border-[#2a2a32] bg-white dark:bg-[#161619] px-3 py-1.5 text-xs font-bold text-[var(--ink)] dark:text-white shadow-2xs hover:bg-[#fff9ea] dark:hover:bg-[#202026] transition"
                >
                  <span>
                    {selectedFilter === 'all'
                      ? 'All communities'
                      : selectedFilter === 'active'
                      ? 'Active only'
                      : 'Paused only'}
                  </span>
                  <ChevronDown size={12} className="text-[var(--muted)] dark:text-[#8c8c9a]" />
                </button>

                {filterDropdownOpen && (
                  <div className="absolute right-0 top-full mt-1 z-30 w-36 rounded-xl border border-[var(--border)] dark:border-[#2a2a32] bg-white dark:bg-[#18181c] p-1 shadow-lg text-xs font-bold">
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedFilter('all')
                        setFilterDropdownOpen(false)
                      }}
                      className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-[#faf6ee] dark:hover:bg-[#22222a] text-[var(--ink)] dark:text-white"
                    >
                      All communities
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedFilter('active')
                        setFilterDropdownOpen(false)
                      }}
                      className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-[#faf6ee] dark:hover:bg-[#22222a] text-[var(--ink)] dark:text-white"
                    >
                      Active only
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedFilter('paused')
                        setFilterDropdownOpen(false)
                      }}
                      className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-[#faf6ee] dark:hover:bg-[#22222a] text-[var(--ink)] dark:text-white"
                    >
                      Paused only
                    </button>
                  </div>
                )}
              </div>

              {/* Time Range Dropdown */}
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setTimeDropdownOpen(!timeDropdownOpen)}
                  className="flex items-center gap-1.5 rounded-lg border border-[var(--border)] dark:border-[#2a2a32] bg-white dark:bg-[#161619] px-3 py-1.5 text-xs font-bold text-[var(--ink)] dark:text-white shadow-2xs hover:bg-[#fff9ea] dark:hover:bg-[#202026] transition"
                >
                  <span>{timeRange}</span>
                  <ChevronDown size={12} className="text-[var(--muted)] dark:text-[#8c8c9a]" />
                </button>

                {timeDropdownOpen && (
                  <div className="absolute right-0 top-full mt-1 z-30 w-28 rounded-xl border border-[var(--border)] dark:border-[#2a2a32] bg-white dark:bg-[#18181c] p-1 shadow-lg text-xs font-bold">
                    <button
                      type="button"
                      onClick={() => {
                        setTimeRange('7d')
                        setTimeDropdownOpen(false)
                      }}
                      className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-[#faf6ee] dark:hover:bg-[#22222a] text-[var(--ink)] dark:text-white"
                    >
                      7d
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setTimeRange('14d')
                        setTimeDropdownOpen(false)
                      }}
                      className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-[#faf6ee] dark:hover:bg-[#22222a] text-[var(--ink)] dark:text-white"
                    >
                      14d
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setTimeRange('30d')
                        setTimeDropdownOpen(false)
                      }}
                      className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-[#faf6ee] dark:hover:bg-[#22222a] text-[var(--ink)] dark:text-white"
                    >
                      30d
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* ======================================================== */}
          {/* 4 CLEAN METRIC CARDS WITH SPARKLINES (EXPLEE-STYLE) */}
          {/* ======================================================== */}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {/* Card 1: OUTREACH SENT */}
            <div className="rounded-xl border border-[var(--border)] dark:border-[#242429] bg-white dark:bg-[#161619] p-4 shadow-2xs">
              <div className="flex items-center justify-between text-[11px] font-black uppercase tracking-wider text-[var(--muted)] dark:text-[#8c8c9a]">
                <span>SENT</span>
                <span className="text-[10px] font-normal normal-case text-[var(--muted)] dark:text-[#8c8c9a]">
                  40 first msgs · 14 follow-ups
                </span>
              </div>
              <div className="mt-2 flex items-baseline gap-2">
                <span className="text-2xl lg:text-3xl font-black text-[var(--ink)] dark:text-white">
                  54
                </span>
                <span className="inline-flex items-center text-[10px] font-black text-emerald-600 dark:text-emerald-400">
                  <TrendingUp size={11} className="mr-0.5" /> 160% vs prev 7d
                </span>
              </div>
              <Sparkline data={[12, 18, 14, 28, 35, 42, 54]} color="#10b981" id="sent" />
            </div>

            {/* Card 2: SIGNALS DELIVERED / CAPTURED */}
            <div className="rounded-xl border border-[var(--border)] dark:border-[#242429] bg-white dark:bg-[#161619] p-4 shadow-2xs">
              <div className="flex items-center justify-between text-[11px] font-black uppercase tracking-wider text-[var(--muted)] dark:text-[#8c8c9a]">
                <span>DELIVERED</span>
                <span className="text-[10px] font-normal normal-case text-[var(--muted)] dark:text-[#8c8c9a]">
                  0 collision overlaps
                </span>
              </div>
              <div className="mt-2 flex items-baseline gap-2">
                <span className="text-2xl lg:text-3xl font-black text-[var(--ink)] dark:text-white">
                  99.1%
                </span>
                <span className="text-[10px] font-bold text-gray-500 dark:text-zinc-400">
                  100% SLA uptime
                </span>
              </div>
              <Sparkline data={[98, 99, 97, 99, 100, 99, 99.1]} color="#0ea5e9" id="deliv" />
            </div>

            {/* Card 3: INTERESTED LEADS */}
            <div className="rounded-xl border border-[var(--border)] dark:border-[#242429] bg-white dark:bg-[#161619] p-4 shadow-2xs">
              <div className="flex items-center justify-between text-[11px] font-black uppercase tracking-wider text-[var(--muted)] dark:text-[#8c8c9a]">
                <span>INTERESTED LEADS</span>
                <span className="text-[10px] font-bold normal-case text-[#c2410c] dark:text-[#fb923c]">
                  6 Hot in Inbox
                </span>
              </div>
              <div className="mt-2 flex items-baseline gap-2">
                <span className="text-2xl lg:text-3xl font-black text-[var(--ink)] dark:text-white">
                  6
                </span>
                <span className="inline-flex items-center text-[10px] font-black text-emerald-600 dark:text-emerald-400">
                  <TrendingUp size={11} className="mr-0.5" /> 50% vs prev 7d
                </span>
              </div>
              <Sparkline data={[1, 2, 0, 3, 2, 5, 6]} color="#8b5cf6" id="leads" />
            </div>

            {/* Card 4: DEMOS BOOKED */}
            <div className="rounded-xl border border-[var(--border)] dark:border-[#242429] bg-white dark:bg-[#161619] p-4 shadow-2xs">
              <div className="flex items-center justify-between text-[11px] font-black uppercase tracking-wider text-[var(--muted)] dark:text-[#8c8c9a]">
                <span>DEMOS BOOKED</span>
                <span className="text-[10px] font-normal normal-case text-[var(--muted)] dark:text-[#8c8c9a]">
                  cal.com/kilobusiness/demo
                </span>
              </div>
              <div className="mt-2 flex items-baseline gap-2">
                <span className="text-2xl lg:text-3xl font-black text-[var(--ink)] dark:text-white">
                  4
                </span>
                <span className="inline-flex items-center text-[10px] font-black text-emerald-600 dark:text-emerald-400">
                  <TrendingUp size={11} className="mr-0.5" /> 100% vs prev 7d
                </span>
              </div>
              <Sparkline data={[0, 1, 1, 2, 2, 3, 4]} color="#f97316" id="demos" />
            </div>
          </div>

          {/* ======================================================== */}
          {/* AI AUTOPILOT STATUS BANNER (EXACT EXPLEE STYLE) */}
          {/* ======================================================== */}
          <div className="rounded-2xl border border-[#d8c5f8] dark:border-[#4d2890] bg-[#fbf9fe] dark:bg-[#171226] p-5 shadow-2xs space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <span className="flex size-7 items-center justify-center rounded-lg bg-[#f1ebff] dark:bg-[#2d1b54] text-[#673ab7] dark:text-[#a78bfa]">
                  <Sparkles size={15} />
                </span>
                <div>
                  <div className="flex items-center gap-1.5">
                    <span className="text-xs font-black text-[var(--ink)] dark:text-white">
                      We're listening across your communities
                    </span>
                    <Info size={12} className="text-[var(--muted)] dark:text-[#a1a1aa] cursor-pointer" />
                  </div>
                  <p className="text-[11px] font-bold text-[#673ab7] dark:text-[#c4b5fd] mt-0.5">
                    21% more hot leads than manual outreach built by hand
                  </p>
                </div>
              </div>

              {/* Active Toggle Switch */}
              <div className="flex items-center gap-2">
                <span className="text-[11px] font-bold text-[var(--muted)] dark:text-[#a1a1aa]">
                  {isAutoListening ? 'Auto-listening' : 'Paused'}
                </span>
                <button
                  type="button"
                  onClick={() => setIsAutoListening(!isAutoListening)}
                  className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                    isAutoListening ? 'bg-[#673ab7] dark:bg-[#8b5cf6]' : 'bg-gray-300 dark:bg-zinc-700'
                  }`}
                >
                  <span
                    className={`pointer-events-none inline-block size-4 transform rounded-full bg-white shadow-lg ring-0 transition duration-200 ease-in-out ${
                      isAutoListening ? 'translate-x-4' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>
            </div>

            {/* 3 Concise Finding Bullets */}
            <div className="border-t border-[#ede7f6] dark:border-[#2b1f48] pt-3 space-y-2 text-xs">
              <div className="flex items-start justify-between gap-4">
                <div className="flex items-start gap-2 min-w-0">
                  <Search size={13} className="text-[#673ab7] dark:text-[#a78bfa] shrink-0 mt-0.5" />
                  <p className="text-[11px] text-[var(--ink)] dark:text-zinc-300 leading-snug">
                    <span className="font-black text-[#673ab7] dark:text-[#c4b5fd]">Finding fleet leads</span>{' '}
                    <span className="font-bold text-[var(--muted)] dark:text-zinc-400">Lagos Founders</span> —{' '}
                    Best positive rate in the project (35.7%, 3 hot leads). 4 dispatchers sharing one WhatsApp phone identified.
                  </p>
                </div>
                <span className="text-[10px] text-[var(--muted)] dark:text-zinc-500 whitespace-nowrap font-mono shrink-0">
                  2h ago
                </span>
              </div>

              <div className="flex items-start justify-between gap-4">
                <div className="flex items-start gap-2 min-w-0">
                  <Search size={13} className="text-[#673ab7] dark:text-[#a78bfa] shrink-0 mt-0.5" />
                  <p className="text-[11px] text-[var(--ink)] dark:text-zinc-300 leading-snug">
                    <span className="font-black text-[#673ab7] dark:text-[#c4b5fd]">Finding haulage leads</span>{' '}
                    <span className="font-bold text-[var(--muted)] dark:text-zinc-400">Logistics Nigeria</span> —{' '}
                    40+ truck operation identified (Emeka Adebayo). Multi-dispatcher collision lock pitched with enterprise SLA.
                  </p>
                </div>
                <span className="text-[10px] text-[var(--muted)] dark:text-zinc-500 whitespace-nowrap font-mono shrink-0">
                  5h ago
                </span>
              </div>

              <div className="flex items-start justify-between gap-4">
                <div className="flex items-start gap-2 min-w-0">
                  <Search size={13} className="text-[#673ab7] dark:text-[#a78bfa] shrink-0 mt-0.5" />
                  <p className="text-[11px] text-[var(--ink)] dark:text-zinc-300 leading-snug">
                    <span className="font-black text-[#673ab7] dark:text-[#c4b5fd]">Finding wholesale leads</span>{' '}
                    <span className="font-bold text-[var(--muted)] dark:text-zinc-400">Ecommerce Africa</span> —{' '}
                    VIP customer support inquiry flagged. Shopify tag sync pitch ready for approval in Inbox.
                  </p>
                </div>
                <span className="text-[10px] text-[var(--muted)] dark:text-zinc-500 whitespace-nowrap font-mono shrink-0">
                  12h ago
                </span>
              </div>
            </div>

            {/* View All Activity Toggle */}
            <div className="border-t border-[#ede7f6] dark:border-[#2b1f48] pt-2">
              <button
                type="button"
                onClick={() => setShowAllActivity(!showAllActivity)}
                className="text-[11px] font-black text-[#673ab7] dark:text-[#a78bfa] hover:underline"
              >
                {showAllActivity ? 'Hide activity details' : 'View all activity'}
              </button>

              {showAllActivity && (
                <div className="mt-2.5 rounded-xl bg-white dark:bg-[#100b1a] p-3 border border-[#ede7f6] dark:border-[#2b1f48] space-y-2 text-[11px]">
                  <p className="font-bold text-[var(--ink)] dark:text-white">Autonomous Ingestion Log:</p>
                  <ul className="space-y-1 text-[var(--muted)] dark:text-zinc-400 font-mono text-[10px]">
                    <li>• Ingested 18 WhatsApp messages from Lagos Founders via Wassender gateway</li>
                    <li>• Ingested 42 Telegram messages from Logistics Nigeria bot webhook</li>
                    <li>• Evaluated 18 candidate founders against positive criteria (owned bike/van fleet)</li>
                    <li>• Filtered out 6 job seeker / freelance rider inquiries (Negative exclusions passed)</li>
                  </ul>
                </div>
              )}
            </div>
          </div>

          {/* ======================================================== */}
          {/* MAIN MASTER TABLE: WHAT EACH COMMUNITY HAS DONE */}
          {/* ======================================================== */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <h2 className="text-xs font-black uppercase tracking-wider text-[var(--muted)] dark:text-[#8c8c9a]">
                  COMMUNITIES
                </h2>
                <span className="rounded-full bg-[#f4eee3] dark:bg-[#202026] px-2 py-0.2 text-[10px] font-black text-[var(--ink)] dark:text-white">
                  {filteredListeners.length}
                </span>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setNewListenerModalOpen(true)}
                  className="flex items-center gap-1 rounded-lg border border-[var(--border)] dark:border-[#2a2a32] bg-white dark:bg-[#18181c] px-2.5 py-1 text-xs font-bold text-[var(--ink)] dark:text-white hover:bg-[#fff9ea] dark:hover:bg-[#202026] transition"
                >
                  <Plus size={12} />
                  <span>New community</span>
                </button>

                <button
                  type="button"
                  onClick={() => setAllPaused(!allPaused)}
                  className="flex items-center gap-1.5 rounded-lg border border-[var(--border)] dark:border-[#2a2a32] bg-white dark:bg-[#18181c] px-2.5 py-1 text-xs font-bold text-[var(--ink)] dark:text-white hover:bg-[#fff9ea] dark:hover:bg-[#202026] transition"
                >
                  {allPaused ? (
                    <>
                      <PlayCircle size={13} className="text-emerald-600 dark:text-emerald-400" />
                      <span>Resume all listeners</span>
                    </>
                  ) : (
                    <>
                      <PauseCircle size={13} className="text-[#c2410c] dark:text-[#fb923c]" />
                      <span>Pause all listeners</span>
                    </>
                  )}
                </button>
              </div>
            </div>

            {/* Clean Single Table */}
            <div className="rounded-xl border border-[var(--border)] dark:border-[#242429] bg-white dark:bg-[#151518] shadow-2xs overflow-hidden">
              <div className="overflow-x-auto custom-scrollbar">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="border-b border-[var(--border)] dark:border-[#242429] bg-[#faf6ee] dark:bg-[#1a1a1f] text-[10px] font-black uppercase tracking-wider text-[var(--muted)] dark:text-[#8c8c9a]">
                      <th className="py-3 px-4">Community Listener</th>
                      <th className="py-3 px-3">State</th>
                      <th className="py-3 px-3 text-right">Members</th>
                      <th className="py-3 px-3 text-right">Signals</th>
                      <th className="py-3 px-3 text-right">Sent</th>
                      <th className="py-3 px-3 text-right">Reply Rate</th>
                      <th className="py-3 px-3 text-center">Interested</th>
                      <th className="py-3 px-3">Status</th>
                      <th className="py-3 px-3 text-center">Demos</th>
                      <th className="py-3 px-4 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#f0ece3] dark:divide-[#222227]">
                    {filteredListeners.map((item) => {
                      const ChannelIcon = item.channel === 'whatsapp' ? WhatsAppIcon : TelegramIcon
                      const channelColor =
                        item.channel === 'whatsapp' ? 'text-[#25D366]' : 'text-[#229ED9]'

                      return (
                        <tr
                          key={item.id}
                          className="transition hover:bg-[#fffef8] dark:hover:bg-[#1c1c22] group cursor-pointer"
                        >
                          {/* Col 1: Community Name + Channel */}
                          <td className="py-3 px-4 align-middle whitespace-nowrap">
                            <Link
                              href={`/listen/${item.slug}`}
                              className="flex items-center gap-2 group-hover:text-[#c2410c] dark:group-hover:text-[#fb923c] transition"
                            >
                              <span className="flex size-6 items-center justify-center rounded-md bg-[#faf6ee] dark:bg-[#202026] border border-[var(--border)] dark:border-[#2a2a32] shrink-0">
                                <ChannelIcon className={`size-3.5 ${channelColor}`} />
                              </span>
                              <span className="font-black text-xs text-[var(--ink)] dark:text-white">
                                {item.name}
                              </span>
                            </Link>
                          </td>

                          {/* Col 2: State */}
                          <td className="py-3 px-3 align-middle whitespace-nowrap">
                            {item.state === 'active' && !allPaused ? (
                              <div className="flex flex-col">
                                <span className="inline-flex items-center gap-1 text-[11px] font-black text-emerald-700 dark:text-emerald-400">
                                  <span className="size-1.5 rounded-full bg-emerald-500 animate-pulse" />
                                  Active
                                </span>
                                <span className="text-[10px] text-[var(--muted)] dark:text-[#80808c] font-mono">
                                  {item.cadenceText}
                                </span>
                              </div>
                            ) : item.state === 'paused' || allPaused ? (
                              <div className="flex flex-col">
                                <span className="inline-flex items-center gap-1 text-[11px] font-bold text-amber-700 dark:text-amber-400">
                                  <span className="size-1.5 rounded-full bg-amber-500" />
                                  Paused
                                </span>
                              </div>
                            ) : (
                              <div className="flex flex-col">
                                <span className="inline-flex items-center gap-1 text-[11px] font-bold text-gray-500 dark:text-gray-400">
                                  <span className="size-1.5 rounded-full bg-gray-400" />
                                  Review
                                </span>
                                <span className="text-[10px] text-[var(--muted)] dark:text-[#80808c]">
                                  pool building
                                </span>
                              </div>
                            )}
                          </td>

                          {/* Col 3: Members */}
                          <td className="py-3 px-3 align-middle text-right whitespace-nowrap font-mono font-bold text-[var(--ink)] dark:text-zinc-200">
                            {item.members.toLocaleString()}
                          </td>

                          {/* Col 4: Signals */}
                          <td className="py-3 px-3 align-middle text-right whitespace-nowrap font-mono font-bold text-[var(--ink)] dark:text-zinc-200">
                            {item.signals !== null ? item.signals : '—'}
                          </td>

                          {/* Col 5: Sent */}
                          <td className="py-3 px-3 align-middle text-right whitespace-nowrap font-mono font-bold text-[var(--ink)] dark:text-zinc-200">
                            {item.sent !== null ? item.sent : '—'}
                          </td>

                          {/* Col 6: Reply Rate */}
                          <td className="py-3 px-3 align-middle text-right whitespace-nowrap font-mono font-black text-[var(--ink)] dark:text-zinc-200">
                            {item.replyRate !== null ? (
                              <span className={item.replyRate !== '—' ? 'text-emerald-700 dark:text-emerald-400' : 'text-gray-400'}>
                                {item.replyRate}
                              </span>
                            ) : (
                              <span className="text-gray-400">—</span>
                            )}
                          </td>

                          {/* Col 7: Interested Count */}
                          <td className="py-3 px-3 align-middle text-center whitespace-nowrap font-mono font-black">
                            {item.interested !== null && item.interested > 0 ? (
                              <span className="text-[var(--ink)] dark:text-white">{item.interested}</span>
                            ) : (
                              <span className="text-gray-400 dark:text-zinc-600">—</span>
                            )}
                          </td>

                          {/* Col 8: Status Badge (e.g. Hot · 3 like Explee) */}
                          <td className="py-3 px-3 align-middle whitespace-nowrap">
                            {item.statusLabel && item.statusCount ? (
                              <span className="inline-flex items-center gap-1 rounded-md bg-[#fff2eb] dark:bg-[#2e1308] px-2 py-0.5 text-[10px] font-black text-[#c2410c] dark:text-[#fb923c] border border-[#fcd8c7] dark:border-[#602510]">
                                <Flame size={10} className="fill-[#c2410c] dark:fill-[#fb923c]" />
                                <span>
                                  {item.statusLabel} · {item.statusCount}
                                </span>
                              </span>
                            ) : (
                              <span className="text-gray-400 dark:text-zinc-600 text-xs">—</span>
                            )}
                          </td>

                          {/* Col 9: Demos Booked */}
                          <td className="py-3 px-3 align-middle text-center whitespace-nowrap font-mono font-black">
                            {item.demosBooked !== null && item.demosBooked > 0 ? (
                              <span className="text-[#0369a1] dark:text-sky-300 bg-sky-50 dark:bg-sky-950/70 px-2 py-0.5 rounded-md border border-sky-200 dark:border-sky-800/80">
                                {item.demosBooked}
                              </span>
                            ) : (
                              <span className="text-gray-400 dark:text-zinc-600">—</span>
                            )}
                          </td>

                          {/* Col 10: Action Link */}
                          <td className="py-3 px-4 align-middle text-right whitespace-nowrap">
                            <Link
                              href={`/listen/${item.slug}`}
                              className="rounded-lg border border-[var(--border)] dark:border-[#2a2a32] bg-[#faf6ee] dark:bg-[#202026] px-2.5 py-1 text-[11px] font-black text-[var(--ink)] dark:text-white hover:bg-[#f2ecdc] dark:hover:bg-[#272730] transition inline-flex items-center gap-1"
                            >
                              <span>Console</span>
                              <ArrowRight size={10} />
                            </Link>
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>

        {/* Add Listener Modal */}
        {newListenerModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 dark:bg-black/70 p-4 backdrop-blur-xs animate-in fade-in duration-150">
            <div className="w-full max-w-md rounded-2xl border border-[var(--border)] dark:border-[#2c2c34] bg-white dark:bg-[#18181c] p-6 shadow-2xl space-y-4">
              <div className="flex items-center justify-between border-b border-[var(--border)] dark:border-[#26262e] pb-3">
                <h3 className="text-base font-black text-[var(--ink)] dark:text-white">
                  Add New Community Listener
                </h3>
                <button
                  type="button"
                  onClick={() => setNewListenerModalOpen(false)}
                  className="rounded-lg p-1 text-[var(--muted)] hover:bg-[#f4eee3] dark:hover:bg-[#25252d] text-[var(--muted)] dark:text-[#a1a1aa]"
                >
                  <X size={16} />
                </button>
              </div>

              <div className="space-y-3 text-xs">
                <div>
                  <label className="block font-black text-[var(--ink)] dark:text-white mb-1">
                    Channel Platform
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setNewChannel('whatsapp')}
                      className={`flex items-center justify-center gap-2 rounded-xl p-2.5 border font-bold transition ${
                        newChannel === 'whatsapp'
                          ? 'border-emerald-500 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-900 dark:text-emerald-400 ring-2 ring-emerald-500'
                          : 'border-[var(--border)] dark:border-[#2c2c34] bg-white dark:bg-[#1c1c22] text-[var(--muted)] dark:text-[#8c8c9a]'
                      }`}
                    >
                      <WhatsAppIcon className="size-4 text-[#25D366]" />
                      <span>WhatsApp Group</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setNewChannel('telegram')}
                      className={`flex items-center justify-center gap-2 rounded-xl p-2.5 border font-bold transition ${
                        newChannel === 'telegram'
                          ? 'border-sky-500 bg-sky-50 dark:bg-sky-950/40 text-sky-900 dark:text-sky-400 ring-2 ring-sky-500'
                          : 'border-[var(--border)] dark:border-[#2c2c34] bg-white dark:bg-[#1c1c22] text-[var(--muted)] dark:text-[#8c8c9a]'
                      }`}
                    >
                      <TelegramIcon className="size-4 text-[#229ED9]" />
                      <span>Telegram Supergroup</span>
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block font-black text-[var(--ink)] dark:text-white mb-1">
                    Group Display Name
                  </label>
                  <input
                    value={newGroupName}
                    onChange={(e) => setNewGroupName(e.target.value)}
                    placeholder="e.g. Kano Haulage Operators"
                    className="w-full rounded-xl border border-[var(--border)] dark:border-[#2c2c34] bg-white dark:bg-[#161619] px-3 py-2 text-xs text-[var(--ink)] dark:text-white outline-none focus:border-[var(--ink)] dark:focus:border-white"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-[var(--border)] dark:border-[#26262e]">
                <button
                  type="button"
                  onClick={() => setNewListenerModalOpen(false)}
                  className="rounded-xl px-4 py-2 text-xs font-bold text-[var(--muted)] dark:text-[#8c8c9a] hover:bg-[#f4eee3] dark:hover:bg-[#25252d]"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setNewListenerModalOpen(false)
                    setNewGroupName('')
                  }}
                  className="rounded-xl bg-[var(--ink)] dark:bg-white px-4 py-2 text-xs font-black text-white dark:text-[#111114] hover:bg-black dark:hover:bg-zinc-200 transition shadow-xs"
                >
                  Create Listener
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </Shell>
  )
}

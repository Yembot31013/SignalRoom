'use client'

import React, { useState, useEffect, Suspense } from 'react'
import Link from 'next/link'
import { usePathname, useSearchParams, useRouter } from 'next/navigation'
import {
  CalendarClock,
  ChevronDown,
  FileCode2,
  Inbox,
  LayoutDashboard,
  Moon,
  Plus,
  SendHorizontal,
  Sparkles,
  Sun,
  Target,
  X,
} from 'lucide-react'
import { listeners, classNames, INBOX_TAB_EVENT, emitInboxTab, type InboxFilterTab } from './data'

export function useTheme() {
  const [isDark, setIsDark] = useState(true)

  useEffect(() => {
    if (typeof window !== 'undefined') {
      const isD = document.documentElement.classList.contains('dark')
      setIsDark(isD)
    }
  }, [])

  const toggleTheme = () => {
    const next = !isDark
    setIsDark(next)
    if (typeof window !== 'undefined') {
      if (next) {
        document.documentElement.classList.add('dark')
        localStorage.setItem('signalroom-theme', 'dark')
      } else {
        document.documentElement.classList.remove('dark')
        localStorage.setItem('signalroom-theme', 'light')
      }
      window.dispatchEvent(new CustomEvent('theme-change', { detail: next ? 'dark' : 'light' }))
    }
  }

  return { isDark, toggleTheme }
}

function ShellNav() {
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const router = useRouter()
  const [newListenerModalOpen, setNewListenerModalOpen] = useState(false)
  const [newGroupChannel, setNewGroupChannel] = useState<'whatsapp' | 'telegram'>('whatsapp')
  const [newGroupName, setNewGroupName] = useState('')
  const [newGroupOffer, setNewGroupOffer] = useState('')
  const { isDark, toggleTheme } = useTheme()

  const [inboxTab, setInboxTab] = useState<string>(() => {
    if (typeof window !== 'undefined') {
      return new URLSearchParams(window.location.search).get('tab') || 'needs-reply'
    }
    return searchParams.get('tab') || 'needs-reply'
  })

  // Synchronize when custom event or history navigation occurs
  useEffect(() => {
    const handleTabEvent = (e: any) => {
      if (e.detail) setInboxTab(e.detail)
    }
    const handlePopState = () => {
      const tab = new URLSearchParams(window.location.search).get('tab') || 'needs-reply'
      setInboxTab(tab)
    }
    window.addEventListener(INBOX_TAB_EVENT as any, handleTabEvent)
    window.addEventListener('popstate', handlePopState)
    return () => {
      window.removeEventListener(INBOX_TAB_EVENT as any, handleTabEvent)
      window.removeEventListener('popstate', handlePopState)
    }
  }, [])

  // Sync if searchParams prop updates
  useEffect(() => {
    const tab = searchParams.get('tab') || 'needs-reply'
    setInboxTab(tab)
  }, [searchParams])

  const isSentActive = pathname === '/inbox' && inboxTab === 'sent'
  const isInboxActive = pathname === '/inbox' && inboxTab !== 'sent'

  const handleNavInbox = () => {
    setInboxTab('needs-reply')
    emitInboxTab('needs-reply')
    if (pathname === '/inbox') {
      window.history.pushState(null, '', '/inbox')
    }
  }

  const handleNavSent = () => {
    setInboxTab('sent')
    emitInboxTab('sent')
    if (pathname === '/inbox') {
      window.history.pushState(null, '', '/inbox?tab=sent')
    }
  }

  return (
    <>
      {/* Navigation Sidebar (Explee-inspired B2B workspace layout) */}
      <aside className="hidden w-[220px] shrink-0 flex-col border-r border-[var(--border)] dark:border-[#222226] bg-[#fff7e8] dark:bg-[#111114] p-3 lg:flex">
        {/* Brand Header */}
        <Link href="/dashboard" className="flex items-center gap-2.5 px-2 pb-3 pt-1">
          <span className="flex size-8 items-center justify-center rounded-xl bg-[var(--ink)] dark:bg-[#ffc93c] text-[var(--yellow)] dark:text-[#111114] shadow-xs">
            <Sparkles size={16} />
          </span>
          <span className="text-[16px] font-black tracking-tight text-[var(--ink)] dark:text-white">
            signal<span className="text-[var(--orange)]">room</span>
          </span>
        </Link>

        {/* Workspace Switcher Card */}
        <div className="mb-4 flex items-center justify-between rounded-xl border border-white/80 dark:border-white/10 bg-white/70 dark:bg-[#18181c] px-3 py-2 shadow-2xs">
          <div className="min-w-0">
            <p className="truncate text-xs font-black text-[var(--ink)] dark:text-white">business.kiloapp.org</p>
            <p className="text-[10px] text-[var(--muted)] dark:text-[#8c8c9a] font-medium">Kilo Business Fleet</p>
          </div>
          <ChevronDown size={13} className="text-[var(--muted)] dark:text-[#8c8c9a] shrink-0" />
        </div>

        <div className="flex-1 overflow-y-auto custom-scrollbar space-y-4 pr-0.5">
          {/* Main Navigation */}
          <div>
            <Link
              href="/dashboard"
              className={classNames(
                'flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-bold transition duration-150',
                pathname === '/dashboard'
                  ? 'bg-[var(--yellow)] text-[var(--ink)] shadow-xs font-black'
                  : 'text-[var(--muted)] dark:text-[#8c8c9a] hover:bg-white dark:hover:bg-[#1a1a20] hover:text-[var(--ink)] dark:hover:text-white'
              )}
            >
              <LayoutDashboard size={15} />
              <span>Dashboard</span>
            </Link>
          </div>

          {/* Section: MAILBOX */}
          <div>
            <p className="status-label mb-1.5 px-3 text-[10px] text-[var(--muted)] dark:text-[#767682]">Mailbox</p>
            <nav className="flex flex-col gap-0.5">
              <Link
                href="/inbox"
                onClick={handleNavInbox}
                className={classNames(
                  'flex items-center justify-between rounded-xl px-3 py-2 text-xs font-bold transition duration-150',
                  isInboxActive
                    ? 'bg-[var(--yellow)] text-[var(--ink)] shadow-xs font-black'
                    : 'text-[var(--muted)] dark:text-[#8c8c9a] hover:bg-white dark:hover:bg-[#1a1a20] hover:text-[var(--ink)] dark:hover:text-white'
                )}
              >
                <div className="flex items-center gap-2.5">
                  <Inbox size={15} />
                  <span>Inbox</span>
                </div>
                <span className="rounded-full bg-[#f48a5b] px-1.5 py-0.2 text-[9px] font-black text-white">
                  4
                </span>
              </Link>

              <Link
                href="/inbox?tab=sent"
                onClick={handleNavSent}
                className={classNames(
                  'flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-bold transition duration-150',
                  isSentActive
                    ? 'bg-[var(--yellow)] text-[var(--ink)] shadow-xs font-black'
                    : 'text-[var(--muted)] dark:text-[#8c8c9a] hover:bg-white dark:hover:bg-[#1a1a20] hover:text-[var(--ink)] dark:hover:text-white'
                )}
              >
                <SendHorizontal size={14} />
                <span>Sent</span>
              </Link>
            </nav>
          </div>

          {/* Section: SETUP */}
          <div>
            <p className="status-label mb-1.5 px-3 text-[10px] text-[var(--muted)] dark:text-[#767682]">Setup</p>
            <nav className="flex flex-col gap-0.5">
              <Link
                href="/docs"
                className={classNames(
                  'flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-bold transition duration-150',
                  pathname === '/docs'
                    ? 'bg-[var(--yellow)] text-[var(--ink)] shadow-xs font-black'
                    : 'text-[var(--muted)] dark:text-[#8c8c9a] hover:bg-white dark:hover:bg-[#1a1a20] hover:text-[var(--ink)] dark:hover:text-white'
                )}
              >
                <FileCode2 size={15} />
                <span>Project docs</span>
              </Link>

              <Link
                href="/targeting"
                className={classNames(
                  'flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-bold transition duration-150',
                  pathname === '/targeting'
                    ? 'bg-[var(--yellow)] text-[var(--ink)] shadow-xs font-black'
                    : 'text-[var(--muted)] dark:text-[#8c8c9a] hover:bg-white dark:hover:bg-[#1a1a20] hover:text-[var(--ink)] dark:hover:text-white'
                )}
              >
                <Target size={15} />
                <span>Targeting</span>
              </Link>

              <Link
                href="/schedule"
                className={classNames(
                  'flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-bold transition duration-150',
                  pathname === '/schedule'
                    ? 'bg-[var(--yellow)] text-[var(--ink)] shadow-xs font-black'
                    : 'text-[var(--muted)] dark:text-[#8c8c9a] hover:bg-white dark:hover:bg-[#1a1a20] hover:text-[var(--ink)] dark:hover:text-white'
                )}
              >
                <CalendarClock size={15} />
                <span>Sending schedule</span>
              </Link>
            </nav>
          </div>

          {/* Section: LISTENERS (Active Community Scrapers) */}
          <div>
            <div className="flex items-center justify-between px-3 mb-1.5">
              <p className="status-label text-[10px] text-[var(--muted)] dark:text-[#767682]">Listeners</p>
              <button
                type="button"
                onClick={() => setNewListenerModalOpen(true)}
                className="flex size-5 items-center justify-center rounded-full bg-white dark:bg-[#1e1e24] text-[var(--muted)] dark:text-[#8c8c9a] shadow-2xs hover:text-[var(--ink)] dark:hover:text-white"
                title="Add new listener group"
                aria-label="Add new listener"
              >
                <Plus size={11} />
              </button>
            </div>

            <div className="flex flex-col gap-1">
              {listeners.map((listener) => {
                const isActive = pathname === `/listen/${listener.slug}`
                return (
                  <Link
                    key={listener.slug}
                    href={`/listen/${listener.slug}`}
                    className={classNames(
                      'group rounded-xl px-3 py-2 transition hover:bg-white dark:hover:bg-[#1a1a20]',
                      isActive
                        ? 'bg-white dark:bg-[#1a1a20] shadow-xs font-bold'
                        : 'text-[var(--ink)] dark:text-zinc-200'
                    )}
                  >
                    <div className="flex items-center gap-2">
                      <span className={`size-2 shrink-0 rounded-full ${listener.dot}`} />
                      <span className="truncate text-xs font-extrabold text-[var(--ink)] dark:text-white">
                        {listener.name}
                      </span>
                      <span className="ml-auto rounded-full bg-[#f0fadf] dark:bg-emerald-950/80 px-1.5 py-0.2 text-[9px] font-bold text-[#3d8320] dark:text-emerald-400 border border-transparent dark:border-emerald-800/40">
                        Live
                      </span>
                    </div>
                    <p className="ml-4 truncate text-[9px] text-[var(--muted)] dark:text-[#8c8c9a]">{listener.source}</p>
                  </Link>
                )
              })}

              <button
                type="button"
                onClick={() => setNewListenerModalOpen(true)}
                className="mt-1 flex items-center gap-2 rounded-xl border border-dashed border-[#dec9ab] dark:border-[#33333d] px-3 py-2 text-left text-xs font-bold text-[var(--muted)] dark:text-[#8c8c9a] transition hover:border-[var(--ink)] dark:hover:border-white hover:text-[var(--ink)] dark:hover:text-white hover:bg-white/50 dark:hover:bg-[#1a1a20]/50"
              >
                <Plus size={13} />
                <span>New listener</span>
              </button>
            </div>
          </div>
        </div>

        {/* User Profile & Theme Switcher Footer */}
        <div className="mt-3 border-t border-[var(--border)] dark:border-[#222226] pt-2.5 space-y-2">
          {/* Quick Theme Toggle Button */}
          <button
            type="button"
            onClick={toggleTheme}
            className="flex items-center justify-between w-full rounded-xl px-2.5 py-1.5 text-xs font-bold text-[var(--muted)] dark:text-[#a1a1aa] hover:bg-white dark:hover:bg-[#1a1a20] hover:text-[var(--ink)] dark:hover:text-white transition"
            title="Toggle Light / Dark mode"
          >
            <div className="flex items-center gap-2">
              {isDark ? (
                <Moon size={14} className="text-purple-400" />
              ) : (
                <Sun size={14} className="text-amber-500" />
              )}
              <span className="text-[11px]">{isDark ? 'Dark mode' : 'Light mode'}</span>
            </div>
            <span className="text-[9px] font-black rounded-md px-1.5 py-0.5 bg-black/5 dark:bg-white/10">
              {isDark ? 'ON' : 'OFF'}
            </span>
          </button>

          <div className="flex items-center gap-2.5 rounded-xl px-2 py-1.5 hover:bg-white/60 dark:hover:bg-[#1a1a20]/60 transition">
            <div className="flex size-8 shrink-0 items-center justify-center rounded-full bg-[var(--ink)] dark:bg-[#282830] text-xs font-black text-white">
              Y
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-xs font-bold text-[var(--ink)] dark:text-white">codewithyembot</p>
              <p className="truncate text-[10px] text-[var(--muted)] dark:text-[#8c8c9a]">codewithyembot@gmail.com</p>
            </div>
          </div>
        </div>
      </aside>

      {/* Modal: Add New Listener */}
      {newListenerModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 dark:bg-black/70 backdrop-blur-xs p-4">
          <div className="w-full max-w-md rounded-2xl border border-[var(--border)] dark:border-[#2a2a30] bg-[#fffcf6] dark:bg-[#161619] p-6 shadow-2xl">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-extrabold text-[var(--ink)] dark:text-white">Add Community Listener</h3>
                <p className="text-xs text-[var(--muted)] dark:text-[#8c8c9a] mt-0.5">
                  Connect Wassender or Telegram group to deploy an autonomous lead listener agent.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setNewListenerModalOpen(false)}
                className="flex size-8 items-center justify-center rounded-full hover:bg-[#ede5d6] dark:hover:bg-[#25252c] text-[var(--muted)] dark:text-white"
              >
                <X size={15} />
              </button>
            </div>

            <div className="mt-5 space-y-4">
              <div>
                <label className="status-label block text-[10px] text-[var(--muted)] dark:text-[#767682] mb-1.5">
                  Platform Bridge
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setNewGroupChannel('whatsapp')}
                    className={`rounded-xl border p-3 text-left transition ${
                      newGroupChannel === 'whatsapp'
                        ? 'border-[#25D366] bg-[#f0fbf4] dark:bg-emerald-950/40 font-black text-[#128c46] dark:text-emerald-400'
                        : 'border-[var(--border)] dark:border-[#2a2a30] bg-white dark:bg-[#1c1c20] font-medium text-[var(--muted)] dark:text-[#8c8c9a]'
                    }`}
                  >
                    <p className="text-xs font-extrabold">WhatsApp Bridge</p>
                    <p className="text-[10px] text-[var(--muted)] dark:text-[#8c8c9a]">Via Wassender API</p>
                  </button>
                  <button
                    type="button"
                    onClick={() => setNewGroupChannel('telegram')}
                    className={`rounded-xl border p-3 text-left transition ${
                      newGroupChannel === 'telegram'
                        ? 'border-[#229ED9] bg-[#f0f8fd] dark:bg-sky-950/40 font-black text-[#1272a2] dark:text-sky-400'
                        : 'border-[var(--border)] dark:border-[#2a2a30] bg-white dark:bg-[#1c1c20] font-medium text-[var(--muted)] dark:text-[#8c8c9a]'
                    }`}
                  >
                    <p className="text-xs font-extrabold">Telegram Scraper</p>
                    <p className="text-[10px] text-[var(--muted)] dark:text-[#8c8c9a]">Via TDLib Client</p>
                  </button>
                </div>
              </div>

              <div>
                <label className="status-label block text-[10px] text-[var(--muted)] dark:text-[#767682] mb-1">
                  Group / Channel Name
                </label>
                <input
                  value={newGroupName}
                  onChange={(e) => setNewGroupName(e.target.value)}
                  placeholder="e.g. Abuja Logistics Operators"
                  className="w-full rounded-xl border border-[var(--border)] dark:border-[#2a2a30] bg-white dark:bg-[#1a1a1f] p-2.5 text-xs text-[var(--ink)] dark:text-white outline-none focus:border-[#f5a623]"
                />
              </div>

              <div>
                <label className="status-label block text-[10px] text-[var(--muted)] dark:text-[#767682] mb-1">
                  Targeting Offer
                </label>
                <textarea
                  value={newGroupOffer}
                  onChange={(e) => setNewGroupOffer(e.target.value)}
                  placeholder="What is the agent offering? (e.g. Automated rider dispatching & live tracking for food delivery)"
                  rows={2}
                  className="w-full resize-none rounded-xl border border-[var(--border)] dark:border-[#2a2a30] bg-white dark:bg-[#1a1a1f] p-2.5 text-xs text-[var(--ink)] dark:text-white outline-none focus:border-[#f5a623]"
                />
              </div>
            </div>

            <div className="mt-6 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setNewListenerModalOpen(false)}
                className="rounded-full px-4 py-2 text-xs font-bold text-[var(--muted)] dark:text-[#8c8c9a] hover:text-[var(--ink)] dark:hover:text-white"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  setNewListenerModalOpen(false)
                  router.push('/listen/lagos-founders')
                }}
                className="rounded-full bg-[var(--ink)] dark:bg-white px-5 py-2 text-xs font-extrabold text-white dark:text-[#111114] transition hover:bg-black dark:hover:bg-zinc-200"
              >
                Deploy Listener
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  )
}

export function Shell({ children }: { children: React.ReactNode }) {
  return (
    <main className="flex h-screen w-screen min-h-0 min-w-0 overflow-hidden bg-[#fffdf8] dark:bg-[#0c0c0e] text-[var(--ink)] dark:text-[#f4f4f6]">
      <div className="flex h-full w-full min-h-0 min-w-0 overflow-hidden">
        <Suspense fallback={<aside className="hidden w-[220px] shrink-0 bg-[#fff7e8] dark:bg-[#111114] lg:flex" />}>
          <ShellNav />
        </Suspense>

        {/* Main Content Viewport */}
        <section className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden bg-[#fffdf8] dark:bg-[#0c0c0e]">
          {children}
        </section>
      </div>
    </main>
  )
}

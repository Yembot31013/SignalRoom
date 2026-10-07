'use client'

import React, { useEffect, useRef, useState, Suspense } from 'react'
import Link from 'next/link'
import { usePathname, useSearchParams, useRouter } from 'next/navigation'
import {
  CalendarClock,
  Check,
  ChevronDown,
  FileCode2,
  Inbox,
  LayoutDashboard,
  Loader2,
  Moon,
  Plus,
  SendHorizontal,
  Sparkles,
  Sun,
  Target,
  Trash2,
} from 'lucide-react'
import { UserButton } from '@clerk/nextjs'
import useSWR from 'swr'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import { IconAction } from '@/components/ui/busy-control'
import { classNames, INBOX_TAB_EVENT, emitInboxTab, hostnameLabel } from './ui'

type WorkspaceSummary = {
  id: string
  name: string
  websiteUrl: string
  slug: string
}

type WorkspacePayload = {
  workspace: WorkspaceSummary | null
  workspaces: WorkspaceSummary[]
  listeners: Array<{
    slug: string
    name: string
    channel: 'whatsapp' | 'telegram'
    groupName?: string
    status?: string
  }>
  leads: Array<{ id: string }>
  nav?: {
    inboxUnread: number
    queuedOutbound: number
  }
}

async function fetchWorkspace(url: string): Promise<WorkspacePayload> {
  const response = await fetch(url)
  const payload: unknown = await response.json()
  if (typeof payload !== 'object' || payload === null || !('data' in payload)) {
    return {
      workspace: null,
      workspaces: [],
      listeners: [],
      leads: [],
      nav: { inboxUnread: 0, queuedOutbound: 0 },
    }
  }
  const data = payload.data as WorkspacePayload | null
  return {
    workspace: data?.workspace ?? null,
    workspaces: data?.workspaces ?? [],
    listeners: data?.listeners ?? [],
    leads: data?.leads ?? [],
    nav: {
      inboxUnread: data?.nav?.inboxUnread ?? 0,
      queuedOutbound: data?.nav?.queuedOutbound ?? 0,
    },
  }
}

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
  const { isDark, toggleTheme } = useTheme()
  const { data, mutate, isLoading } = useSWR('/api/workspace', fetchWorkspace)
  const workspace = data?.workspace ?? null
  const workspaces = data?.workspaces ?? []
  const sidebarListeners = (data?.listeners ?? []).map((listener) => ({
    slug: listener.slug,
    name: listener.name,
    source: listener.groupName ?? listener.channel,
    dot: listener.channel === 'telegram' ? 'bg-[#5bc0eb]' : 'bg-[#8bd450]',
  }))
  const inboxUnread = data?.nav?.inboxUnread ?? 0
  const queuedOutbound = data?.nav?.queuedOutbound ?? 0

  const [menuOpen, setMenuOpen] = useState(false)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [deletingId, setDeletingId] = useState<string | null>(null)
  const [pendingDelete, setPendingDelete] = useState<WorkspaceSummary | null>(null)
  const [menuError, setMenuError] = useState<string | null>(null)
  const menuRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!menuOpen) return
    const onPointer = (event: MouseEvent) => {
      if (!menuRef.current?.contains(event.target as Node)) setMenuOpen(false)
    }
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMenuOpen(false)
    }
    window.addEventListener('mousedown', onPointer)
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('mousedown', onPointer)
      window.removeEventListener('keydown', onKey)
    }
  }, [menuOpen])

  const [inboxTab, setInboxTab] = useState<string>(() => {
    if (typeof window !== 'undefined') {
      return new URLSearchParams(window.location.search).get('tab') || 'needs-reply'
    }
    return searchParams.get('tab') || 'needs-reply'
  })

  useEffect(() => {
    const handleTabEvent = (e: Event) => {
      if (e instanceof CustomEvent && typeof e.detail === 'string') {
        setInboxTab(e.detail)
      }
    }
    const handlePopState = () => {
      const tab = new URLSearchParams(window.location.search).get('tab') || 'needs-reply'
      setInboxTab(tab)
    }
    window.addEventListener(INBOX_TAB_EVENT, handleTabEvent)
    window.addEventListener('popstate', handlePopState)
    return () => {
      window.removeEventListener(INBOX_TAB_EVENT, handleTabEvent)
      window.removeEventListener('popstate', handlePopState)
    }
  }, [])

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

  async function switchWorkspace(workspaceId: string) {
    if (workspaceId === workspace?.id) {
      setMenuOpen(false)
      return
    }
    setBusyId(workspaceId)
    setMenuError(null)
    try {
      const response = await fetch('/api/workspace', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ workspaceId }),
      })
      if (!response.ok) throw new Error('Could not switch workspace.')
      await mutate()
      setMenuOpen(false)
      router.refresh()
      if (pathname.startsWith('/listen/')) router.push('/dashboard')
    } catch (caught) {
      setMenuError(caught instanceof Error ? caught.message : 'Could not switch workspace.')
    } finally {
      setBusyId(null)
    }
  }

  function askDeleteWorkspace(workspaceId: string) {
    const target = workspaces.find((item) => item.id === workspaceId)
    if (!target) return
    setMenuOpen(false)
    setPendingDelete(target)
  }

  async function confirmDeleteWorkspace() {
    if (!pendingDelete) return
    const workspaceId = pendingDelete.id
    setDeletingId(workspaceId)
    setBusyId(workspaceId)
    setMenuError(null)
    try {
      const response = await fetch('/api/workspace', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ workspaceId }),
      })
      if (!response.ok) throw new Error('Could not delete workspace.')
      const remaining = workspaces.filter((item) => item.id !== workspaceId)
      setPendingDelete(null)
      await mutate()
      if (remaining.length === 0) {
        router.push('/onboarding')
      } else {
        router.refresh()
        router.push('/dashboard')
      }
    } catch (caught) {
      setMenuError(caught instanceof Error ? caught.message : 'Could not delete workspace.')
    } finally {
      setDeletingId(null)
      setBusyId(null)
    }
  }

  return (
    <>
      <aside className="hidden w-[220px] shrink-0 flex-col border-r border-[var(--border)] dark:border-[#222226] bg-[#fff7e8] dark:bg-[#111114] p-3 lg:flex">
        <Link href="/dashboard" className="flex items-center gap-2.5 px-2 pb-3 pt-1">
          <span className="flex size-8 items-center justify-center rounded-xl bg-[var(--ink)] dark:bg-[#ffc93c] text-[var(--yellow)] dark:text-[#111114] shadow-xs">
            <Sparkles size={16} />
          </span>
          <span className="text-[16px] font-black tracking-tight text-[var(--ink)] dark:text-white">
            signal<span className="text-[var(--orange)]">room</span>
          </span>
        </Link>

        <div className="relative mb-4" ref={menuRef}>
          <button
            type="button"
            onClick={() => setMenuOpen((open) => !open)}
            className="flex w-full items-center justify-between rounded-xl border border-white/80 dark:border-white/10 bg-white/70 dark:bg-[#18181c] px-3 py-2 shadow-2xs text-left transition hover:bg-white dark:hover:bg-[#1e1e24]"
            aria-expanded={menuOpen}
            aria-haspopup="menu"
          >
            <div className="min-w-0">
              <p className="truncate text-xs font-black text-[var(--ink)] dark:text-white">
                {workspace
                  ? hostnameLabel(workspace.websiteUrl)
                  : isLoading
                    ? 'Loading…'
                    : 'No workspace'}
              </p>
              <p className="truncate text-[10px] text-[var(--muted)] dark:text-[#8c8c9a] font-medium">
                {workspace?.name ?? 'Create from a product URL'}
              </p>
            </div>
            <ChevronDown
              size={13}
              className={classNames(
                'text-[var(--muted)] dark:text-[#8c8c9a] shrink-0 transition',
                menuOpen && 'rotate-180',
              )}
            />
          </button>

          {menuOpen ? (
            <div
              role="menu"
              className="absolute left-0 right-0 top-[calc(100%+6px)] z-50 overflow-hidden rounded-xl border border-[var(--border)] dark:border-[#2a2a32] bg-white dark:bg-[#161619] shadow-lg"
            >
              <div className="max-h-56 overflow-y-auto custom-scrollbar py-1">
                {workspaces.length === 0 ? (
                  <p className="px-3 py-2 text-[11px] text-[var(--muted)]">No workspaces yet.</p>
                ) : (
                  workspaces.map((item) => {
                    const active = item.id === workspace?.id
                    return (
                      <div
                        key={item.id}
                        className="flex items-center gap-1 px-1.5 py-0.5"
                      >
                        <button
                          type="button"
                          role="menuitem"
                          disabled={busyId === item.id}
                          onClick={() => void switchWorkspace(item.id)}
                          className={classNames(
                            'flex min-w-0 flex-1 items-center gap-2 rounded-lg px-2 py-1.5 text-left transition',
                            active
                              ? 'bg-[var(--yellow)]/40 dark:bg-[#ffc93c]/15'
                              : 'hover:bg-[#f7f1e6] dark:hover:bg-[#1e1e24]',
                          )}
                        >
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-[11px] font-bold text-[var(--ink)] dark:text-white">
                              {item.name}
                            </p>
                            <p className="truncate text-[10px] text-[var(--muted)]">
                              {hostnameLabel(item.websiteUrl)}
                            </p>
                          </div>
                          {busyId === item.id && deletingId !== item.id ? (
                            <Loader2 size={12} className="shrink-0 animate-spin text-[var(--muted)]" />
                          ) : active ? (
                            <Check size={12} className="shrink-0 text-[var(--ink)] dark:text-[#ffc93c]" />
                          ) : null}
                        </button>
                        <IconAction
                          label={`Delete ${item.name}`}
                          busy={deletingId === item.id}
                          disabled={busyId === item.id}
                          onClick={() => askDeleteWorkspace(item.id)}
                          className="text-[var(--muted)] hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/40"
                        >
                          <Trash2 size={12} />
                        </IconAction>
                      </div>
                    )
                  })
                )}
              </div>
              {menuError ? (
                <p className="border-t border-[var(--border)] px-3 py-2 text-[10px] text-red-600 dark:border-[#2a2a32]">
                  {menuError}
                </p>
              ) : null}
              <div className="border-t border-[var(--border)] dark:border-[#2a2a32] p-1.5">
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setMenuOpen(false)
                    router.push('/onboarding')
                  }}
                  className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-[11px] font-bold text-[var(--ink)] dark:text-white hover:bg-[#f7f1e6] dark:hover:bg-[#1e1e24]"
                >
                  <Plus size={12} />
                  New workspace
                </button>
              </div>
            </div>
          ) : null}
        </div>

        <div className="flex-1 overflow-y-auto custom-scrollbar space-y-4 pr-0.5">
          <div>
            <Link
              href="/dashboard"
              className={classNames(
                'flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-bold transition duration-150',
                pathname === '/dashboard'
                  ? 'bg-[var(--yellow)] text-[var(--ink)] shadow-xs font-black'
                  : 'text-[var(--muted)] dark:text-[#8c8c9a] hover:bg-white dark:hover:bg-[#1a1a20] hover:text-[var(--ink)] dark:hover:text-white',
              )}
            >
              <LayoutDashboard size={15} />
              <span>Dashboard</span>
            </Link>
          </div>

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
                    : 'text-[var(--muted)] dark:text-[#8c8c9a] hover:bg-white dark:hover:bg-[#1a1a20] hover:text-[var(--ink)] dark:hover:text-white',
                )}
              >
                <div className="flex items-center gap-2.5">
                  <Inbox size={15} />
                  <span>Inbox</span>
                </div>
                {inboxUnread > 0 ? (
                  <span className="rounded-full bg-[#f48a5b] px-1.5 py-0.2 text-[9px] font-black text-white">
                    {inboxUnread}
                  </span>
                ) : null}
              </Link>

              <Link
                href="/inbox?tab=sent"
                onClick={handleNavSent}
                className={classNames(
                  'flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-bold transition duration-150',
                  isSentActive
                    ? 'bg-[var(--yellow)] text-[var(--ink)] shadow-xs font-black'
                    : 'text-[var(--muted)] dark:text-[#8c8c9a] hover:bg-white dark:hover:bg-[#1a1a20] hover:text-[var(--ink)] dark:hover:text-white',
                )}
              >
                <SendHorizontal size={14} />
                <span>Sent</span>
              </Link>
            </nav>
          </div>

          <div>
            <p className="status-label mb-1.5 px-3 text-[10px] text-[var(--muted)] dark:text-[#767682]">Setup</p>
            <nav className="flex flex-col gap-0.5">
              <Link
                href="/docs"
                className={classNames(
                  'flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-bold transition duration-150',
                  pathname === '/docs'
                    ? 'bg-[var(--yellow)] text-[var(--ink)] shadow-xs font-black'
                    : 'text-[var(--muted)] dark:text-[#8c8c9a] hover:bg-white dark:hover:bg-[#1a1a20] hover:text-[var(--ink)] dark:hover:text-white',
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
                    : 'text-[var(--muted)] dark:text-[#8c8c9a] hover:bg-white dark:hover:bg-[#1a1a20] hover:text-[var(--ink)] dark:hover:text-white',
                )}
              >
                <Target size={15} />
                <span>Targeting</span>
              </Link>

              <Link
                href="/schedule"
                className={classNames(
                  'flex items-center justify-between rounded-xl px-3 py-2 text-xs font-bold transition duration-150',
                  pathname === '/schedule'
                    ? 'bg-[var(--yellow)] text-[var(--ink)] shadow-xs font-black'
                    : 'text-[var(--muted)] dark:text-[#8c8c9a] hover:bg-white dark:hover:bg-[#1a1a20] hover:text-[var(--ink)] dark:hover:text-white',
                )}
              >
                <div className="flex items-center gap-2.5">
                  <CalendarClock size={15} />
                  <span>Sending schedule</span>
                </div>
                {queuedOutbound > 0 ? (
                  <span className="rounded-full bg-[#0277bd] px-1.5 py-0.2 text-[9px] font-black text-white dark:bg-sky-600">
                    {queuedOutbound}
                  </span>
                ) : null}
              </Link>
            </nav>
          </div>

          <div>
            <div className="flex items-center justify-between px-3 mb-1.5">
              <p className="status-label text-[10px] text-[var(--muted)] dark:text-[#767682]">Listeners</p>
              <button
                type="button"
                onClick={() => router.push('/listen/new')}
                className="flex size-5 items-center justify-center rounded-full bg-white dark:bg-[#1e1e24] text-[var(--muted)] dark:text-[#8c8c9a] shadow-2xs hover:text-[var(--ink)] dark:hover:text-white"
                title="Add new listener group"
                aria-label="Add new listener"
              >
                <Plus size={11} />
              </button>
            </div>

            <div className="flex flex-col gap-1">
              {sidebarListeners.length === 0 ? (
                <p className="px-3 py-1 text-[10px] text-[var(--muted)]">No listeners yet.</p>
              ) : (
                sidebarListeners.map((listener) => {
                  const isActive = pathname === `/listen/${listener.slug}`
                  return (
                    <Link
                      key={listener.slug}
                      href={`/listen/${listener.slug}`}
                      className={classNames(
                        'group rounded-xl px-3 py-2 transition hover:bg-white dark:hover:bg-[#1a1a20]',
                        isActive
                          ? 'bg-white dark:bg-[#1a1a20] shadow-xs font-bold'
                          : 'text-[var(--ink)] dark:text-zinc-200',
                      )}
                    >
                      <div className="flex items-center gap-2">
                        <span className={`size-2 shrink-0 rounded-full ${listener.dot}`} />
                        <span className="truncate text-xs font-extrabold text-[var(--ink)] dark:text-white">
                          {listener.name}
                        </span>
                      </div>
                      <p className="ml-4 truncate text-[9px] text-[var(--muted)] dark:text-[#8c8c9a]">
                        {listener.source}
                      </p>
                    </Link>
                  )
                })
              )}

              <button
                type="button"
                onClick={() => router.push('/listen/new')}
                className="mt-1 flex items-center gap-2 rounded-xl border border-dashed border-[#dec9ab] dark:border-[#33333d] px-3 py-2 text-left text-xs font-bold text-[var(--muted)] dark:text-[#8c8c9a] transition hover:border-[var(--ink)] dark:hover:border-white hover:text-[var(--ink)] dark:hover:text-white hover:bg-white/50 dark:hover:bg-[#1a1a20]/50"
              >
                <Plus size={13} />
                <span>New listener</span>
              </button>
            </div>
          </div>
        </div>

        <div className="mt-3 border-t border-[var(--border)] dark:border-[#222226] pt-2.5 space-y-2">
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
            <UserButton />
          </div>
        </div>
      </aside>
      <ConfirmDialog
        open={pendingDelete !== null}
        title="Delete this workspace?"
        description={
          pendingDelete
            ? `“${pendingDelete.name}” and its listeners and leads will be removed. This cannot be undone.`
            : ''
        }
        confirmLabel="Delete workspace"
        tone="danger"
        busy={deletingId !== null}
        error={pendingDelete ? menuError : null}
        onCancel={() => {
          if (deletingId) return
          setPendingDelete(null)
        }}
        onConfirm={() => void confirmDeleteWorkspace()}
      />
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

        <section className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden bg-[#fffdf8] dark:bg-[#0c0c0e]">
          {children}
        </section>
      </div>
    </main>
  )
}

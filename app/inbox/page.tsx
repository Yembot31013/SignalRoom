'use client'

import { Suspense, useEffect, useMemo, useRef, useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import {
  ChevronDown,
  Clock,
  Flame,
  Inbox,
  MessageSquareDot,
  MessageSquareText,
  PanelRight,
  PanelRightClose,
  Pause,
  Phone,
  Play,
  Search,
  SendHorizontal,
  Star,
  Tag,
  X,
} from 'lucide-react'
import useSWR, { useSWRConfig } from 'swr'
import { Shell } from '@/components/signalroom/shell'
import { WhatsAppIcon, TelegramIcon } from '@/components/signalroom/channel-icons'
import { classNames, type InboxFilterTab } from '@/components/signalroom/ui'
import { LeadInfoPanel } from '@/components/inbox/lead-info-panel'
import { ThreadBubble } from '@/components/inbox/thread-bubble'
import { ThreadLabelMenu, ThreadLabelPill } from '@/components/inbox/thread-label-menu'
import { ThreadSendFailureNotice } from '@/components/inbox/thread-send-failure'
import { SendEtaChip } from '@/components/schedule/send-eta-chip'
import { EmptyState } from '@/components/ui/empty-state'
import { ProfileAvatar } from '@/components/ui/profile-avatar'
import { readApiEnvelope } from '@/lib/http/envelope'
import { composerDraftFromLead } from '@/lib/inbox/composer-draft'
import { dash, initials, shortDate, timeAgo, toneFromId } from '@/lib/inbox/display'
import { extractSendFailure } from '@/lib/inbox/send-failure'
import { displayThreadLabel } from '@/lib/inbox/thread-labels'
import { formatSendEta } from '@/lib/schedule/format-send-eta'
import type { ThreadLabel } from '@/lib/schemas'

type LeadRow = {
  id: string
  name: string
  role?: string
  company?: string
  bio?: string
  channel?: string
  phone?: string
  handle?: string
  avatarUrl?: string
  profileAbout?: string
  profileSyncedAt?: string
  inboxStatus?: InboxFilterTab
  leadApproval?: 'pending' | 'approved' | 'skipped'
  outreachDirection?: string
  signalQuote?: string
  signalContext?: string
  reasons?: string[]
  intentScore?: number
  dealEstimate?: string
  preview?: string
  timestamp?: string
  currentDraft?: string
  threadLabel?: ThreadLabel
  listenerId?: string
  listenerName?: string
  source?: string
  starred?: boolean
  unread?: boolean
  flaggedAsHot?: boolean
  outreachPaused?: boolean
  notes?: Array<{ id: string; author: string; text: string; time: string }>
  telegramAccessHash?: string
  autoReply?: { scheduledAt: string; draft: string }
  messages?: Array<{
    id: string
    sender: string
    text: string
    time: string
    status?: string
    deletedAt?: string
    systemKind?: string
    relatedLeadId?: string
    relatedLeadName?: string
    mediaKind?: 'video' | 'image' | 'audio' | 'document'
    mediaUrl?: string
    mediaFileName?: string
    mediaMimeType?: string
    mediaByteSize?: number
    replyToId?: string
    replyToText?: string
  }>
}

type ListenerRow = {
  id: string
  name: string
  slug?: string
  groupName?: string
  groupAvatarUrl?: string
}

type InboxPayload = {
  leads: LeadRow[]
  listeners?: ListenerRow[]
  nav?: { inboxUnread: number; queuedOutbound: number }
}

const STATUS_FILTERS: Array<{ id: 'all' | ThreadLabel; label: string }> = [
  { id: 'all', label: 'All labels' },
  { id: 'Hot', label: '🔥 Hot' },
  { id: 'Interested', label: '✨ Interested' },
  { id: 'Reply scheduled', label: '⚡ Reply scheduled' },
  { id: 'Demo Booked', label: '📅 Demo Booked' },
  { id: 'Out of office', label: '🌴 Out of office' },
  { id: 'Not interested', label: '🚫 Not interested' },
  { id: 'Wrong number', label: '📵 Wrong number' },
]

function useNowTick(intervalMs = 30_000): Date {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), intervalMs)
    return () => window.clearInterval(id)
  }, [intervalMs])
  return now
}

async function fetchInbox(url: string): Promise<InboxPayload> {
  const response = await fetch(url)
  const envelope = readApiEnvelope(await response.json())
  if (!envelope?.success || !envelope.data || typeof envelope.data !== 'object') {
    return { leads: [], listeners: [], nav: { inboxUnread: 0, queuedOutbound: 0 } }
  }
  const data = envelope.data as InboxPayload
  return {
    ...data,
    leads: data.leads ?? [],
    listeners: data.listeners ?? [],
    nav: {
      inboxUnread: data.nav?.inboxUnread ?? 0,
      queuedOutbound: data.nav?.queuedOutbound ?? 0,
    },
  }
}

function InboxContent() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const tabParam = searchParams.get('tab')
  const focusLeadId = searchParams.get('lead')
  const activeTab: InboxFilterTab =
    tabParam === 'sent' ? 'sent' : tabParam === 'got-reply' ? 'got-reply' : 'needs-reply'

  const { mutate: globalMutate } = useSWRConfig()
  const { data, isLoading, mutate } = useSWR('/api/workspace', fetchInbox, {
    refreshInterval: (latest) => {
      const rows = latest?.leads ?? []
      const listenerRows = latest?.listeners ?? []
      if (rows.some((lead) => !lead.avatarUrl && !lead.profileSyncedAt)) return 15_000
      if (listenerRows.some((listener) => !listener.groupAvatarUrl)) return 15_000
      if (
        rows.some((lead) => {
          const at = lead.autoReply?.scheduledAt
          return Boolean(
            at &&
              Date.parse(at) <= Date.now() &&
              (lead.messages ?? []).length === 0 &&
              (lead.leadApproval ?? 'pending') === 'approved',
          )
        })
      ) {
        return 20_000
      }
      return 0
    },
  })

  const leadsList = data?.leads ?? []
  const listeners = data?.listeners ?? []
  const listenersById = useMemo(() => {
    const map = new Map<string, ListenerRow>()
    for (const listener of listeners) map.set(listener.id, listener)
    return map
  }, [listeners])
  const now = useNowTick()

  const [selectedId, setSelectedId] = useState<string | null>(null)
  useEffect(() => {
    if (!focusLeadId || leadsList.length === 0) return
    const lead = leadsList.find((row) => row.id === focusLeadId)
    if (!lead) return
    const tab = (lead.inboxStatus ?? 'needs-reply') as InboxFilterTab
    if (tab !== activeTab) {
      const next =
        tab === 'needs-reply' ? `/inbox?lead=${lead.id}` : `/inbox?tab=${tab}&lead=${lead.id}`
      router.replace(next)
      return
    }
    setSelectedId(lead.id)
  }, [focusLeadId, leadsList, activeTab, router])
  const [searchQuery, setSearchQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState<'all' | ThreadLabel>('all')
  const [sourceFilter, setSourceFilter] = useState('all')
  const [sourceMenuOpen, setSourceMenuOpen] = useState(false)
  const [statusMenuOpen, setStatusMenuOpen] = useState(false)
  const [detailsOpen, setDetailsOpen] = useState(true)
  const [composerTab, setComposerTab] = useState<'reply' | 'note'>('reply')
  const [draft, setDraft] = useState('')
  const [composerEditing, setComposerEditing] = useState(false)
  const [draftGenerating, setDraftGenerating] = useState(false)
  const [suggestedSendAt, setSuggestedSendAt] = useState<string | null>(null)
  const [sendBusy, setSendBusy] = useState(false)
  const [sendError, setSendError] = useState<string | null>(null)
  const [warmBusy, setWarmBusy] = useState(false)
  const [warmNotice, setWarmNotice] = useState<string | null>(null)
  const [noteText, setNoteText] = useState('')
  const [directionDraft, setDirectionDraft] = useState('')
  const [approveBusy, setApproveBusy] = useState(false)
  const [approveError, setApproveError] = useState<string | null>(null)
  const [noteBusy, setNoteBusy] = useState(false)

  const sourceDropdownRef = useRef<HTMLDivElement>(null)
  const statusFilterRef = useRef<HTMLDivElement>(null)
  const messagesEndRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    function onDoc(event: MouseEvent) {
      if (sourceDropdownRef.current && !sourceDropdownRef.current.contains(event.target as Node)) {
        setSourceMenuOpen(false)
      }
      if (statusFilterRef.current && !statusFilterRef.current.contains(event.target as Node)) {
        setStatusMenuOpen(false)
      }
    }
    document.addEventListener('mousedown', onDoc)
    return () => document.removeEventListener('mousedown', onDoc)
  }, [])

  const tabCounts = useMemo(
    () => ({
      'needs-reply': leadsList.filter((lead) => (lead.inboxStatus ?? 'needs-reply') === 'needs-reply')
        .length,
      'got-reply': leadsList.filter((lead) => lead.inboxStatus === 'got-reply').length,
      sent: leadsList.filter((lead) => lead.inboxStatus === 'sent').length,
    }),
    [leadsList],
  )

  const filteredLeads = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    return leadsList.filter((lead) => {
      if ((lead.inboxStatus ?? 'needs-reply') !== activeTab) return false
      if (sourceFilter !== 'all' && (lead.listenerName || lead.source || '') !== sourceFilter) {
        return false
      }
      if (
        statusFilter !== 'all' &&
        displayThreadLabel({
          threadLabel: (lead.threadLabel ?? 'Needs reply') as ThreadLabel,
          inboxStatus: lead.inboxStatus ?? 'needs-reply',
        }) !== statusFilter
      ) {
        return false
      }
      if (!q) return true
      const hay = [
        lead.name,
        lead.company,
        lead.role,
        lead.preview,
        lead.listenerName,
        lead.source,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()
      return hay.includes(q)
    })
  }, [leadsList, activeTab, sourceFilter, statusFilter, searchQuery])

  const selected =
    (selectedId ? leadsList.find((lead) => lead.id === selectedId) : null) ??
    filteredLeads[0] ??
    null

  useEffect(() => {
    if (selectedId && leadsList.some((lead) => lead.id === selectedId)) return
    setSelectedId(filteredLeads[0]?.id ?? null)
  }, [filteredLeads, leadsList, selectedId])

  useEffect(() => {
    if (!selected) return
    // Prefer scheduled follow-up/reply body when one is queued; never echo last sent DM.
    const existing = composerDraftFromLead(selected)
    setDraft(existing)
    setDirectionDraft(selected.outreachDirection ?? '')
    setApproveError(null)
    setComposerTab('reply')
    setComposerEditing(false)
    setDraftGenerating(false)
    setSendError(null)
    setWarmNotice(null)
    setSuggestedSendAt(selected.autoReply?.scheduledAt ?? null)

    const needsOpenDraft =
      (selected.inboxStatus ?? 'needs-reply') === 'needs-reply' &&
      (selected.leadApproval ?? 'pending') === 'approved' &&
      (selected.messages ?? []).some((message) => message.sender === 'lead')

    if (!needsOpenDraft) return

    const leadId = selected.id
    let cancelled = false
    let pollTimer: number | undefined
    if (!existing.trim()) setDraftGenerating(true)

    // keepalive + server `after()` so leaving the thread / closing the tab still finishes.
    void fetch(`/api/leads/${leadId}/draft`, { method: 'POST', keepalive: true })
      .then(async (response) => {
        const envelope = readApiEnvelope(await response.json())
        const payload =
          envelope?.data && typeof envelope.data === 'object'
            ? (envelope.data as {
                draft?: string
                generating?: boolean
                suggestedAt?: string | null
              })
            : null
        if (!cancelled && typeof payload?.suggestedAt === 'string' && payload.suggestedAt) {
          setSuggestedSendAt(payload.suggestedAt)
        }
        const nextDraft = typeof payload?.draft === 'string' ? payload.draft : ''
        if (nextDraft.trim()) {
          if (!cancelled) {
            setDraft(nextDraft)
            setDraftGenerating(false)
          }
          await mutate()
          return
        }
        if (!payload?.generating) {
          if (!cancelled) setDraftGenerating(false)
          return
        }
        // Poll until the background generation lands on currentDraft.
        let attempts = 0
        const poll = async () => {
          if (cancelled) return
          attempts += 1
          const refreshed = await mutate()
          const row = refreshed?.leads.find((lead) => lead.id === leadId)
          const ready = row?.autoReply?.draft || row?.currentDraft || ''
          if (ready.trim()) {
            if (!cancelled) {
              setDraft(ready)
              setDraftGenerating(false)
            }
            return
          }
          if (attempts >= 30) {
            if (!cancelled) setDraftGenerating(false)
            return
          }
          pollTimer = window.setTimeout(() => {
            void poll()
          }, 2000)
        }
        pollTimer = window.setTimeout(() => {
          void poll()
        }, 1500)
      })
      .catch(() => {
        if (!cancelled) setDraftGenerating(false)
      })

    return () => {
      cancelled = true
      if (pollTimer) window.clearTimeout(pollTimer)
    }
  }, [selected?.id])

  // Keep composer in sync when background draft generation lands via SWR.
  // Also clear local draft when the server cleared it after a successful send.
  useEffect(() => {
    if (!selected || composerEditing) return
    const fromServer = composerDraftFromLead(selected)
    if (fromServer !== draft) {
      setDraft(fromServer)
      if (fromServer) setDraftGenerating(false)
    }
    if (selected.autoReply?.scheduledAt) {
      setSuggestedSendAt(selected.autoReply.scheduledAt)
    } else if (!fromServer) {
      setSuggestedSendAt(null)
    }
  }, [selected?.id, selected?.currentDraft, selected?.autoReply?.draft, selected?.autoReply?.scheduledAt, selected?.messages?.length, composerEditing])

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [selected?.id, selected?.messages?.length])

  function openLeadById(leadId: string) {
    const lead = leadsList.find((row) => row.id === leadId)
    if (!lead) return
    const tab = (lead.inboxStatus ?? 'needs-reply') as InboxFilterTab
    if (tab !== activeTab) {
      router.push(`/inbox?tab=${tab}`)
    }
    void selectLead(lead)
  }

  async function selectLead(lead: LeadRow) {
    setSelectedId(lead.id)
    if (!lead.unread || (lead.inboxStatus ?? 'needs-reply') !== 'needs-reply') return
    const bumpNav = (current: InboxPayload | undefined): InboxPayload | undefined => {
      if (!current) return current
      return {
        ...current,
        leads: current.leads.map((row) =>
          row.id === lead.id ? { ...row, unread: false } : row,
        ),
        nav: {
          inboxUnread: Math.max(0, (current.nav?.inboxUnread ?? 1) - 1),
          queuedOutbound: current.nav?.queuedOutbound ?? 0,
        },
      }
    }
    await mutate(bumpNav, { revalidate: false })
    await globalMutate('/api/workspace', bumpNav as never, { revalidate: false })
    try {
      await fetch(`/api/leads/${lead.id}/read`, { method: 'POST' })
      await globalMutate('/api/workspace')
    } catch {
      await mutate()
      await globalMutate('/api/workspace')
    }
  }

  async function patchLead(leadId: string, body: Record<string, unknown>) {
    const response = await fetch(`/api/leads/${leadId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    })
    const envelope = readApiEnvelope(await response.json())
    if (!response.ok || !envelope?.success) {
      throw new Error(envelope?.error ?? 'Could not update this chat.')
    }
    await mutate()
  }

  async function togglePaused(leadId: string, outreachPaused: boolean) {
    setSendError(null)
    try {
      await patchLead(leadId, { outreachPaused })
    } catch (caught) {
      setSendError(caught instanceof Error ? caught.message : 'Could not pause this chat.')
    }
  }

  async function holdOutbound(leadId: string, holdOutbound: boolean) {
    await patchLead(leadId, { holdOutbound })
  }

  async function toggleStarred(leadId: string, starred: boolean) {
    await mutate(
      (current) =>
        current
          ? {
              ...current,
              leads: current.leads.map((row) =>
                row.id === leadId ? { ...row, starred } : row,
              ),
            }
          : current,
      { revalidate: false },
    )
    try {
      await patchLead(leadId, { starred })
    } catch {
      await mutate()
    }
  }

  async function approveLead(decision: 'approved' | 'skipped') {
    if (!selected) return
    setApproveBusy(true)
    setApproveError(null)
    try {
      const response = await fetch(`/api/leads/${selected.id}/approve`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          decision,
          outreachDirection: directionDraft.trim() || selected.outreachDirection,
          draft: draft.trim() || selected.currentDraft,
        }),
      })
      const envelope = readApiEnvelope(await response.json())
      if (!envelope?.success) throw new Error(envelope?.error ?? 'Could not update approval')
      await mutate()
    } catch (caught) {
      setApproveError(caught instanceof Error ? caught.message : 'Could not update approval')
    } finally {
      setApproveBusy(false)
    }
  }

  async function saveNote() {
    if (!selected || !noteText.trim() || noteBusy) return
    setNoteBusy(true)
    try {
      const response = await fetch(`/api/leads/${selected.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ note: { text: noteText.trim() } }),
      })
      const envelope = readApiEnvelope(await response.json())
      if (!response.ok || !envelope?.success) throw new Error(envelope?.error ?? 'Could not save note')
      setNoteText('')
      await mutate()
    } finally {
      setNoteBusy(false)
    }
  }

  function switchTab(tab: InboxFilterTab) {
    router.replace(tab === 'needs-reply' ? '/inbox' : `/inbox?tab=${tab}`)
  }

  const pendingApproval = selected && (selected.leadApproval ?? 'pending') === 'pending'
  const hasQueuedAutoReply = Boolean(selected?.autoReply?.scheduledAt && selected.autoReply.draft)
  const selectedScheduledAt =
    !pendingApproval && selected?.autoReply?.scheduledAt
      ? selected.autoReply.scheduledAt
      : undefined
  const selectedEta = selectedScheduledAt ? formatSendEta(selectedScheduledAt, now) : null
  const suggestedEta =
    !selectedScheduledAt && suggestedSendAt ? formatSendEta(suggestedSendAt, now) : null
  const hasReplyDraftBody = Boolean(
    draft.trim() || selected?.currentDraft?.trim() || selected?.autoReply?.draft?.trim(),
  )
  const sendFailure = !pendingApproval ? extractSendFailure(selected) : null
  const sendFailureBlocksComposer = Boolean(sendFailure && !sendFailure.retryable)
  const sendFailureDraftMode = Boolean(sendFailure?.retryable && hasReplyDraftBody)
  const needsReplyDraft =
    !pendingApproval &&
    (selected?.inboxStatus ?? 'needs-reply') === 'needs-reply' &&
    (hasReplyDraftBody || draftGenerating)
  const showOutboundActions =
    !pendingApproval &&
    !sendFailureBlocksComposer &&
    (hasQueuedAutoReply || needsReplyDraft || sendFailureDraftMode)
  const composerLocked = Boolean(
    draftGenerating ||
      sendFailureBlocksComposer ||
      ((hasQueuedAutoReply || needsReplyDraft || sendFailureDraftMode) &&
        !composerEditing &&
        !pendingApproval),
  )
  const sendNowBlockedForPeer = Boolean(sendFailure?.needsPeerWarm)
  const canWarmPeer = Boolean(
    sendFailure?.needsPeerWarm && selected?.channel === 'telegram',
  )
  const selectedGroupAvatar = selected?.listenerId
    ? listenersById.get(selected.listenerId)?.groupAvatarUrl
    : undefined

  async function prepareTelegramContact() {
    if (!selected || warmBusy) return
    setWarmBusy(true)
    setWarmNotice(null)
    setSendError(null)
    try {
      const response = await fetch(`/api/leads/${selected.id}/warm-dm`, { method: 'POST' })
      const envelope = readApiEnvelope(await response.json())
      if (!response.ok || !envelope?.success) {
        throw new Error(envelope?.error ?? 'Could not prepare this Telegram contact.')
      }
      const payload =
        envelope.data && typeof envelope.data === 'object'
          ? (envelope.data as { ready?: boolean; error?: string })
          : null
      if (!payload?.ready) {
        throw new Error(
          payload?.error ||
            'Still cannot resolve this contact from the group. Try again after they post, or check they are still a member.',
        )
      }
      setWarmNotice('Contact prepared — Send now is unlocked.')
      await mutate()
      await globalMutate('/api/workspace')
    } catch (caught) {
      setSendError(
        caught instanceof Error ? caught.message : 'Could not prepare this Telegram contact.',
      )
    } finally {
      setWarmBusy(false)
    }
  }

  async function queueOrSendReply(mode: 'schedule' | 'now') {
    if (!selected || sendBusy || draftGenerating) return
    const failure = extractSendFailure(selected)
    if (failure && !failure.retryable) {
      setSendError('This send error is not fixable from here — composer stays locked.')
      return
    }
    if (failure?.needsPeerWarm) {
      setSendError('Prepare contact first — Send now stays disabled until Telegram peer is ready.')
      return
    }
    if (selected.outreachPaused) {
      setSendError('This chat is paused. Resume it before sending.')
      return
    }
    const body = draft.trim() || selected.currentDraft?.trim() || ''
    if (body.length < 8) {
      setSendError('Write a short reply before scheduling or sending.')
      return
    }
    setSendBusy(true)
    setSendError(null)
    setWarmNotice(null)
    try {
      const response = await fetch(`/api/leads/${selected.id}/send`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mode, draft: body }),
      })
      const envelope = readApiEnvelope(await response.json())
      if (!response.ok || !envelope?.success) {
        throw new Error(envelope?.error ?? 'Could not queue the reply.')
      }
      const payload =
        envelope.data && typeof envelope.data === 'object'
          ? (envelope.data as { scheduledAt?: string; delivered?: boolean })
          : null
      setComposerEditing(false)
      if (mode === 'now' && payload?.delivered) {
        // Clear first-DM composer residue; mutate reloads follow-up autoReply if queued.
        setDraft('')
        setSuggestedSendAt(null)
        setSendError(null)
      } else if (typeof payload?.scheduledAt === 'string') {
        setSuggestedSendAt(payload.scheduledAt)
      }
      await mutate()
      await globalMutate('/api/workspace')
    } catch (caught) {
      setSendError(caught instanceof Error ? caught.message : 'Could not queue the reply.')
    } finally {
      setSendBusy(false)
    }
  }

  return (
    <div className="relative flex h-full w-full min-h-0 min-w-0 flex-1 overflow-hidden bg-[#fffdf8] text-[var(--ink)] dark:bg-[#0c0c0e] dark:text-[#f4f4f6]">
      {/* COLUMN 1 — conversation list */}
      <aside className="flex h-full min-h-0 w-[320px] shrink-0 flex-col border-r border-[var(--border)] bg-[#fffcf6] dark:border-[#222226] dark:bg-[#111114] 2xl:w-[340px]">
        <div className="shrink-0 border-b border-[var(--border)] p-3.5 dark:border-[#222226]">
          <div className="flex items-center justify-between">
            <span className="status-label text-[10px] text-[var(--muted)] dark:text-[#8c8c9a]">
              Mailbox / Leads
            </span>
            <span className="rounded-full bg-[#f2ecdf] px-2 py-0.5 text-[10px] font-extrabold dark:bg-[#202026]">
              {leadsList.length} total
            </span>
          </div>
          <div className="mt-1 flex items-baseline justify-between">
            <h1 className="text-lg font-black tracking-tight dark:text-white">Inbox</h1>
            <span className="text-[11px] font-medium text-[var(--muted)] dark:text-[#8c8c9a]">
              {filteredLeads.length} {filteredLeads.length === 1 ? 'thread' : 'threads'}
            </span>
          </div>

          <div className="relative mt-2" ref={sourceDropdownRef}>
            <button
              type="button"
              onClick={() => setSourceMenuOpen((open) => !open)}
              className="flex w-full items-center justify-between rounded-xl border border-[var(--border)] bg-white px-3 py-1.5 text-left shadow-2xs dark:border-[#2a2a30] dark:bg-[#161619]"
            >
              <div className="flex min-w-0 items-center gap-2">
                <span className="text-[9px] font-bold uppercase tracking-wider text-[var(--muted)]">
                  Campaign:
                </span>
                <span className="truncate text-xs font-black dark:text-white">
                  {sourceFilter === 'all' ? 'All' : sourceFilter}
                </span>
              </div>
              <ChevronDown size={12} className="shrink-0 text-[var(--muted)]" />
            </button>
            {sourceMenuOpen ? (
              <div className="absolute left-0 right-0 z-30 mt-1 overflow-hidden rounded-xl border border-[var(--border)] bg-white p-1.5 shadow-xl dark:border-[#2a2a30] dark:bg-[#161619]">
                <button
                  type="button"
                  onClick={() => {
                    setSourceFilter('all')
                    setSourceMenuOpen(false)
                  }}
                  className={classNames(
                    'flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-xs font-bold',
                    sourceFilter === 'all'
                      ? 'bg-[#fff4c9] dark:bg-[#282010] dark:text-[#ffc93c]'
                      : 'hover:bg-[#fffaf0] dark:hover:bg-[#202026]',
                  )}
                >
                  <span>All Listeners</span>
                  <span className="rounded-full bg-[#f4eee3] px-1.5 text-[9px] dark:bg-[#242429]">
                    {leadsList.length}
                  </span>
                </button>
                {listeners.map((listener) => {
                  const count = leadsList.filter(
                    (lead) => (lead.listenerName || lead.source) === listener.name,
                  ).length
                  return (
                    <button
                      key={listener.id}
                      type="button"
                      onClick={() => {
                        setSourceFilter(listener.name)
                        setSourceMenuOpen(false)
                      }}
                      className={classNames(
                        'flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-xs',
                        sourceFilter === listener.name
                          ? 'bg-[#fff4c9] font-black dark:bg-[#282010] dark:text-[#ffc93c]'
                          : 'hover:bg-[#fffaf0] dark:hover:bg-[#202026]',
                      )}
                    >
                      <span className="truncate">{listener.name}</span>
                      <span className="rounded-full bg-[#f4eee3] px-1.5 text-[9px] dark:bg-[#242429]">
                        {count}
                      </span>
                    </button>
                  )
                })}
              </div>
            ) : null}
          </div>

          <div className="relative mt-2">
            <Search size={13} className="absolute left-3 top-2 text-[var(--muted)]" />
            <input
              value={searchQuery}
              onChange={(event) => setSearchQuery(event.target.value)}
              placeholder="Search by name, company..."
              className="w-full rounded-full border border-[var(--border)] bg-white py-1.5 pl-8 pr-6 text-xs outline-none shadow-2xs dark:border-[#2a2a30] dark:bg-[#161619] dark:text-white"
            />
            {searchQuery ? (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-2.5 top-1.5 flex size-4 items-center justify-center rounded-full bg-[#eee7db] dark:bg-[#25252c]"
              >
                <X size={10} />
              </button>
            ) : null}
          </div>

          <div className="mt-2.5 flex items-center gap-1 rounded-xl bg-[#ece5d8] p-1 dark:bg-[#1c1c22]">
            {(
              [
                ['needs-reply', MessageSquareDot, tabCounts['needs-reply'], 'Needs reply'],
                ['got-reply', Inbox, tabCounts['got-reply'], 'Got reply'],
                ['sent', SendHorizontal, tabCounts.sent, 'Sent'],
              ] as const
            ).map(([id, Icon, count, label]) => {
              const active = activeTab === id
              return (
                <button
                  key={id}
                  type="button"
                  title={label}
                  onClick={() => switchTab(id)}
                  className={classNames(
                    'flex items-center justify-center gap-1.5 rounded-lg py-1.5 whitespace-nowrap transition',
                    active
                      ? 'flex-1 bg-white px-2.5 text-xs font-black shadow-xs dark:bg-[#282832] dark:text-white'
                      : 'px-2.5 text-xs font-medium text-[var(--muted)] dark:text-[#8c8c9a]',
                  )}
                >
                  <Icon size={14} className={active ? 'text-[#e5a01d]' : 'text-[var(--muted)]'} />
                  {active ? <span>{label}</span> : null}
                  <span
                    className={classNames(
                      'rounded-full px-1.5 text-[9px] font-black',
                      active
                        ? 'bg-[#ffe8b3] text-[#7d5600] dark:bg-[#382b0e] dark:text-[#ffc93c]'
                        : 'bg-white/70 text-[var(--muted)] dark:bg-white/10',
                    )}
                  >
                    {count}
                  </span>
                </button>
              )
            })}
          </div>

          <div className="relative mt-2" ref={statusFilterRef}>
            <div className="flex items-center justify-between text-[11px]">
              <button
                type="button"
                onClick={() => setStatusMenuOpen((open) => !open)}
                className="flex items-center gap-1.5 font-bold text-[var(--muted)] hover:text-[var(--ink)] dark:text-[#8c8c9a]"
              >
                <Tag size={11} />
                <span>Status:</span>
                <span className="font-black text-[var(--ink)] dark:text-white">
                  {STATUS_FILTERS.find((row) => row.id === statusFilter)?.label || 'All'}
                </span>
                <ChevronDown size={11} />
              </button>
              {statusFilter !== 'all' ? (
                <button
                  type="button"
                  onClick={() => setStatusFilter('all')}
                  className="text-[10px] text-[var(--muted)]"
                >
                  Clear
                </button>
              ) : null}
            </div>
            {statusMenuOpen ? (
              <div className="absolute left-0 right-0 z-30 mt-1 overflow-hidden rounded-xl border border-[var(--border)] bg-white p-1 shadow-lg dark:border-[#2a2a30] dark:bg-[#161619]">
                {STATUS_FILTERS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      setStatusFilter(opt.id)
                      setStatusMenuOpen(false)
                    }}
                    className={classNames(
                      'flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-xs',
                      statusFilter === opt.id
                        ? 'bg-[#fff4c9] font-black dark:bg-[#282010] dark:text-[#ffc93c]'
                        : 'hover:bg-[#fffaf0] dark:hover:bg-[#202026]',
                    )}
                  >
                    <span>{opt.label}</span>
                    {statusFilter === opt.id ? <span className="text-[10px]">✓</span> : null}
                  </button>
                ))}
              </div>
            ) : null}
          </div>
        </div>

        <div className="custom-scrollbar min-h-0 flex-1 overflow-y-auto p-2.5">
          {isLoading ? (
            <div className="space-y-2 p-2" aria-busy="true">
              {Array.from({ length: 5 }).map((_, index) => (
                <div
                  key={index}
                  className="h-24 animate-pulse rounded-xl border border-[var(--border)] bg-white dark:border-[#242429] dark:bg-[#161619]"
                />
              ))}
            </div>
          ) : filteredLeads.length === 0 ? (
            <div className="flex flex-col items-center justify-center p-6 text-center">
              <div className="flex size-10 items-center justify-center rounded-xl bg-[#f4eee3] text-[var(--muted)] dark:bg-[#1f1f24]">
                <Search size={16} />
              </div>
              <p className="mt-2 text-xs font-black dark:text-white">No threads found</p>
              <p className="mt-0.5 text-[11px] text-[var(--muted)]">
                Try another tab or filter.
              </p>
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('')
                  setStatusFilter('all')
                  setSourceFilter('all')
                }}
                className="mt-2.5 rounded-full bg-[var(--ink)] px-3 py-1 text-[10px] font-bold text-white dark:bg-white dark:text-[#0c0c0e]"
              >
                Reset filters
              </button>
            </div>
          ) : (
            filteredLeads.map((lead) => {
              const isSelected = selected?.id === lead.id
              const ChannelIcon = lead.channel === 'telegram' ? TelegramIcon : WhatsAppIcon
              const channelColor =
                lead.channel === 'telegram' ? 'text-[#229ED9]' : 'text-[#25D366]'
              const tone = toneFromId(lead.id)
              return (
                <button
                  key={lead.id}
                  type="button"
                  onClick={() => void selectLead(lead)}
                  className={classNames(
                    'group relative mb-2 w-full rounded-xl border p-3.5 text-left transition duration-150',
                    isSelected
                      ? 'border-[#f5a623] bg-[#fffdf5] shadow-xs ring-1 ring-[#f5a623]/30 dark:bg-[#201d14]'
                      : 'border-[var(--border)] bg-white hover:border-[#d6cbbc] hover:shadow-2xs dark:border-[#242429] dark:bg-[#161619]',
                  )}
                >
                  {isSelected ? (
                    <span className="absolute top-3.5 bottom-3.5 left-1 w-1 rounded-full bg-[#f5a623]" />
                  ) : null}
                  <div className="flex items-start gap-2.5">
                    <div className="relative shrink-0">
                      {lead.avatarUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={lead.avatarUrl}
                          alt=""
                          className="size-9 rounded-xl object-cover ring-2 ring-white dark:ring-[#242429]"
                        />
                      ) : (
                        <div
                          className={`flex size-9 items-center justify-center rounded-xl text-[11px] font-black text-[var(--ink)] shadow-2xs ring-2 ring-white dark:ring-[#242429] ${tone}`}
                        >
                          {initials(lead.name)}
                        </div>
                      )}
                      <div className="absolute -right-1 -bottom-1 flex size-3.5 items-center justify-center rounded-full bg-white shadow-xs dark:bg-[#161619]">
                        <ChannelIcon className={`size-2.5 ${channelColor}`} />
                      </div>
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-1">
                        <p className="truncate text-xs font-black dark:text-white">
                          {dash(lead.name)}
                          {lead.unread ? (
                            <span className="ml-1 inline-block size-1.5 rounded-full bg-[#f5a623]" />
                          ) : null}
                        </p>
                        <span className="shrink-0 text-[10px] font-medium text-[var(--muted)]">
                          {timeAgo(lead.timestamp, now)}
                        </span>
                      </div>
                      <p className="truncate text-[10px] text-[var(--muted)] dark:text-[#8c8c9a]">
                        {dash(lead.role)} · {dash(lead.company)}
                      </p>
                    </div>
                  </div>
                  <p className="mt-2 line-clamp-2 text-xs leading-relaxed text-[#4f4b45] dark:text-zinc-300">
                    {dash(lead.preview || lead.outreachDirection)}
                  </p>
                  <div className="mt-2.5 flex items-center justify-between gap-1.5 pt-0.5">
                    <div className="flex min-w-0 items-center gap-1.5">
                      <ThreadLabelPill
                        label={displayThreadLabel({
                          threadLabel: (lead.threadLabel ?? 'Needs reply') as ThreadLabel,
                          inboxStatus: lead.inboxStatus ?? 'needs-reply',
                        })}
                      />
                      <span className="truncate rounded-full bg-[#f4eee3] px-2 py-0.5 text-[9px] font-bold text-[var(--muted)] dark:bg-[#242429] dark:text-zinc-300">
                        {dash(lead.listenerName || lead.source)}
                      </span>
                    </div>
                    <span
                      role="button"
                      tabIndex={0}
                      aria-label={lead.starred ? 'Unstar' : 'Star'}
                      onClick={(event) => {
                        event.stopPropagation()
                        void toggleStarred(lead.id, !lead.starred)
                      }}
                      onKeyDown={(event) => {
                        if (event.key === 'Enter' || event.key === ' ') {
                          event.preventDefault()
                          event.stopPropagation()
                          void toggleStarred(lead.id, !lead.starred)
                        }
                      }}
                      className={classNames(
                        'flex size-5 items-center justify-center rounded-full transition',
                        lead.starred
                          ? 'text-[#f5a623]'
                          : 'text-transparent group-hover:text-[var(--muted)]',
                      )}
                    >
                      <Star size={11} className={lead.starred ? 'fill-[#f5a623]' : ''} />
                    </span>
                  </div>
                </button>
              )
            })
          )}
        </div>
      </aside>

      {/* COLUMN 2 — thread */}
      <section className="flex min-h-0 min-w-0 flex-1 flex-col bg-[#fffefb] dark:bg-[#0c0c0e]">
        {selected ? (
          <>
            <header className="shrink-0 border-b border-[var(--border)] bg-white/95 px-6 py-3.5 backdrop-blur-md dark:border-[#222226] dark:bg-[#111114]/90">
              <div className="flex items-center justify-between gap-4">
                <div className="flex min-w-0 items-center gap-3">
                  <div className="flex shrink-0 items-center -space-x-1.5">
                    <ProfileAvatar
                      name={selected.listenerName || selected.source || 'Group'}
                      avatarUrl={selectedGroupAvatar}
                      size="sm"
                      className="!size-8 !rounded-xl ring-2 ring-white dark:ring-[#222226]"
                    />
                    <ProfileAvatar
                      name={selected.name}
                      avatarUrl={selected.avatarUrl}
                      size="sm"
                      className="!size-8 !rounded-xl ring-2 ring-white dark:ring-[#222226]"
                    />
                  </div>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-semibold text-[var(--muted)]">You</span>
                      <span className="text-[10px] text-[var(--muted)]">➔</span>
                      <h2 className="truncate text-sm font-black dark:text-white">
                        {dash(selected.name)}
                      </h2>
                      <span className="text-xs text-[var(--muted)]">·</span>
                      <span className="truncate text-xs font-bold text-[var(--muted)]">
                        {dash(selected.company)}
                      </span>
                      <span className="flex items-center gap-1 rounded-full bg-[#f4eee3] px-2 py-0.5 text-[9px] font-extrabold text-[var(--muted)] dark:bg-[#202026] dark:text-zinc-300">
                        {selected.channel === 'telegram' ? (
                          <TelegramIcon className="size-2.5 text-[#229ED9]" />
                        ) : (
                          <WhatsAppIcon className="size-2.5 text-[#25D366]" />
                        )}
                        <span>{dash(selected.listenerName || selected.source)}</span>
                      </span>
                    </div>
                    <p className="truncate text-[11px] text-[var(--muted)] dark:text-[#8c8c9a]">
                      {dash(selected.role)} · {shortDate(selected.timestamp)} (
                      {timeAgo(selected.timestamp, now)})
                    </p>
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void togglePaused(selected.id, !selected.outreachPaused)}
                    className={classNames(
                      'flex items-center gap-1 rounded-full border px-3 py-1.5 text-xs font-bold shadow-2xs',
                      selected.outreachPaused
                        ? 'border-[#e2b72f] bg-[#fff4c9] text-[#7d5600] dark:bg-[#332608] dark:text-[#fcd34d]'
                        : 'border-[var(--border)] bg-white text-[var(--ink)] dark:border-[#2a2a30] dark:bg-[#161619] dark:text-white',
                    )}
                  >
                    {selected.outreachPaused ? <Play size={12} /> : <Pause size={12} />}
                    {selected.outreachPaused ? 'Resume' : 'Pause'}
                  </button>
                  <ThreadLabelMenu
                    leadId={selected.id}
                    value={displayThreadLabel({
                      threadLabel: (selected.threadLabel ?? 'Needs reply') as ThreadLabel,
                      inboxStatus: selected.inboxStatus ?? 'needs-reply',
                    })}
                    onChanged={() => void mutate()}
                  />
                  {(selected.phone || selected.handle) ? (
                    <a
                      href={`tel:${selected.phone || selected.handle}`}
                      className="hidden items-center gap-1 rounded-full border border-[var(--border)] bg-white px-3 py-1.5 text-xs font-bold shadow-2xs md:flex dark:border-[#2a2a30] dark:bg-[#161619]"
                    >
                      <Phone size={12} className="text-[var(--muted)]" />
                      Call
                    </a>
                  ) : null}
                  <button
                    type="button"
                    onClick={() => void toggleStarred(selected.id, !selected.starred)}
                    aria-label="Star lead"
                    className={classNames(
                      'flex size-8 items-center justify-center rounded-full border transition',
                      selected.starred
                        ? 'border-[#e2b72f] bg-[#fff4c9] text-[#b8860b] dark:bg-[#332608] dark:text-[#fcd34d]'
                        : 'border-[var(--border)] bg-white text-[var(--muted)] dark:border-[#2a2a30] dark:bg-[#161619]',
                    )}
                  >
                    <Star
                      size={13}
                      className={selected.starred ? 'fill-[#b8860b] dark:fill-[#fcd34d]' : ''}
                    />
                  </button>
                  <button
                    type="button"
                    onClick={() => setDetailsOpen((open) => !open)}
                    className={classNames(
                      'flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-extrabold shadow-2xs transition',
                      detailsOpen
                        ? 'border-[#e2b72f] bg-[#fff4c9] text-[#7d5600] dark:bg-[#332608] dark:text-[#fcd34d]'
                        : 'border-[var(--border)] bg-white text-[var(--ink)] dark:border-[#2a2a30] dark:bg-[#161619] dark:text-white',
                    )}
                  >
                    {detailsOpen ? <PanelRightClose size={13} /> : <PanelRight size={13} />}
                    <span>Lead Info</span>
                  </button>
                </div>
              </div>
            </header>

            {selected.outreachPaused ? (
              <div className="shrink-0 border-b border-[#e2b72f] bg-[#fff8ec] px-6 py-2 text-[11px] font-semibold text-[#7d5600] dark:border-[#3a3010] dark:bg-[#1c1c20] dark:text-[#fcd34d]">
                Chat paused. Nothing queued will send until you resume.
              </div>
            ) : null}

            {pendingApproval ? (
              <div className="shrink-0 space-y-3 border-b border-[var(--border)] bg-[#fff8ec] px-6 py-4 dark:border-[#222226] dark:bg-[#1c1c20]">
                <p className="text-[10px] font-bold uppercase tracking-wide text-[var(--muted)]">
                  Approve lead · see message direction
                </p>
                {selected.signalQuote ? (
                  <blockquote className="rounded-xl border border-[var(--border)] bg-white px-3 py-2 text-[12px] dark:border-[#222226] dark:bg-[#161619]">
                    “{selected.signalQuote}”
                  </blockquote>
                ) : null}
                <label className="block">
                  <span className="text-[11px] font-bold">Outreach direction</span>
                  <textarea
                    value={directionDraft}
                    onChange={(event) => setDirectionDraft(event.target.value)}
                    rows={2}
                    className="mt-1 w-full resize-none rounded-xl border border-[var(--border)] bg-white px-3 py-2 text-xs outline-none dark:border-[#222226] dark:bg-[#161619]"
                  />
                </label>
                {approveError ? <p className="text-[11px] text-red-600">{approveError}</p> : null}
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={approveBusy}
                    onClick={() => void approveLead('approved')}
                    className="rounded-full bg-[var(--yellow)] px-4 py-2 text-[11px] font-bold text-[var(--ink)] disabled:opacity-50"
                  >
                    {approveBusy ? 'Scheduling…' : 'Approve & schedule'}
                  </button>
                  <button
                    type="button"
                    disabled={approveBusy}
                    onClick={() => void approveLead('skipped')}
                    className="rounded-full border border-[var(--border)] px-4 py-2 text-[11px] font-bold disabled:opacity-50 dark:border-[#222226]"
                  >
                    Skip
                  </button>
                </div>
              </div>
            ) : null}

            <div className="custom-scrollbar min-h-0 flex-1 overflow-y-auto px-6 py-4">
              <div className="mx-auto max-w-[840px] space-y-3.5">
                {selected.threadLabel === 'Hot' || selected.threadLabel === 'Interested' ? (
                  <div className="flex items-center gap-2 rounded-xl border border-[#f5dda6] bg-[#fff9ea] px-4 py-2.5 text-xs dark:border-[#523315] dark:bg-[#26180a]">
                    <Flame size={14} className="text-[#c2410c] dark:text-[#fb923c]" />
                    <span className="font-bold text-[#6e4600] dark:text-[#fed7aa]">
                      {selected.threadLabel === 'Hot'
                        ? 'Hot: they showed interest'
                        : 'Interested: they engaged — draft a clear reply'}
                    </span>
                  </div>
                ) : null}

                {selectedEta && selectedScheduledAt ? (
                  <div className="flex items-center justify-between gap-3 rounded-xl border border-[#d8c5f8] bg-[#f5f0ff] px-4 py-2.5 text-xs dark:border-[#432377] dark:bg-[#1a132c]">
                    <div className="min-w-0 flex items-center gap-2">
                      <Clock size={14} className="shrink-0 text-[#673ab7]" />
                      <span className="font-bold text-[#4527a0] dark:text-[#d8b4fe]">
                        {(selected.messages ?? []).length === 0
                          ? 'First DM scheduled'
                          : selected.inboxStatus === 'needs-reply'
                            ? 'Reply scheduled'
                            : 'Follow-up scheduled'}{' '}
                        · {selectedEta.label}
                      </span>
                    </div>
                    <SendEtaChip scheduledAt={selectedScheduledAt} now={now} />
                  </div>
                ) : null}

                <div className="relative my-3 flex items-center justify-center">
                  <div className="absolute inset-0 flex items-center">
                    <div className="w-full border-t border-[var(--border)] dark:border-[#242429]" />
                  </div>
                  <span className="relative rounded-full bg-[#f4eee3] px-3 py-0.5 text-[9px] font-extrabold tracking-wider text-[var(--muted)] uppercase dark:bg-[#1a1a20] dark:text-[#8c8c9a]">
                    Conversation history
                  </span>
                </div>

                {(selected.messages ?? []).length === 0 && !sendFailure ? (
                  <EmptyState
                    icon={<MessageSquareText size={22} strokeWidth={1.75} />}
                    title={pendingApproval ? 'Waiting on approval' : 'No messages yet'}
                    body={
                      pendingApproval
                        ? 'Approve this lead to queue the first DM into Schedule.'
                        : selectedEta
                          ? 'First DM is queued — it will land here after send.'
                          : 'Thread is empty.'
                    }
                    accent="warm"
                  />
                ) : (
                  (selected.messages ?? []).map((message) => (
                    <ThreadBubble
                      key={message.id}
                      message={message}
                      onOpenRelatedLead={openLeadById}
                    />
                  ))
                )}
                {sendFailure ? (
                  <ThreadSendFailureNotice
                    message={sendFailure.message}
                    retryable={sendFailure.retryable}
                    actionHint={sendFailure.actionHint}
                    needsPeerWarm={sendFailure.needsPeerWarm}
                    warmAvailable={canWarmPeer}
                    warmBusy={warmBusy}
                    onWarm={() => void prepareTelegramContact()}
                  />
                ) : null}
                <div ref={messagesEndRef} />
              </div>
            </div>

            <footer className="shrink-0 border-t border-[var(--border)] bg-white p-3.5 sm:p-4 dark:border-[#222226] dark:bg-[#111114]">
              <div className="mx-auto max-w-[840px]">
                <div className="rounded-2xl border border-[var(--border)] bg-[#fffbf4] p-3.5 shadow-xs dark:border-[#26262b] dark:bg-[#161619]">
                  <div className="flex items-center gap-1.5 border-b border-[var(--border)] px-1 pb-2 dark:border-[#242429]">
                    <button
                      type="button"
                      onClick={() => setComposerTab('reply')}
                      className={classNames(
                        'flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-extrabold',
                        composerTab === 'reply'
                          ? 'bg-[#e7f9ee] text-[#128c46] dark:bg-[#0f2d1a] dark:text-[#4ade80]'
                          : 'text-[var(--muted)]',
                      )}
                    >
                      {selected.channel === 'telegram' ? (
                        <TelegramIcon className="size-3 text-[#229ED9]" />
                      ) : (
                        <WhatsAppIcon className="size-3 text-[#25D366]" />
                      )}
                      {hasQueuedAutoReply && !pendingApproval
                        ? (selected.messages ?? []).length === 0
                          ? `Scheduled first DM to ${selected.name.split(' ')[0] || 'lead'}`
                          : `Scheduled follow-up to ${selected.name.split(' ')[0] || 'lead'}`
                        : `Draft reply to ${selected.name.split(' ')[0] || 'lead'}`}
                    </button>
                    <button
                      type="button"
                      onClick={() => setComposerTab('note')}
                      className={classNames(
                        'rounded-full px-3 py-1 text-xs font-extrabold',
                        composerTab === 'note'
                          ? 'bg-[#fff4c9] text-[#7d5600] dark:bg-[#332608] dark:text-[#fcd34d]'
                          : 'text-[var(--muted)]',
                      )}
                    >
                      Internal note
                    </button>
                  </div>

                  {composerTab === 'reply' ? (
                    <div className="pt-2">
                      <textarea
                        value={draft}
                        onChange={(event) => setDraft(event.target.value)}
                        rows={3}
                        readOnly={composerLocked}
                        disabled={sendFailureBlocksComposer}
                        placeholder={
                          sendFailureBlocksComposer
                            ? 'Composer locked — this send error is not fixable from here'
                            : sendFailureDraftMode && !composerEditing
                              ? sendNowBlockedForPeer
                                ? 'Draft locked — Prepare contact first (Send now disabled)'
                                : 'Draft locked — Edit to change, or Send now to retry'
                              : draftGenerating
                                ? 'Generating draft…'
                                : hasQueuedAutoReply
                                  ? 'Scheduled message…'
                                  : 'Draft a short reply…'
                        }
                        className={classNames(
                          'w-full resize-none bg-transparent px-2 text-xs outline-none',
                          composerLocked ? 'opacity-70' : '',
                          sendFailureBlocksComposer ? 'cursor-not-allowed' : '',
                        )}
                      />
                      {sendFailureBlocksComposer ? (
                        <p className="mt-1 px-2 text-[10px] font-semibold text-red-700 dark:text-red-300">
                          {sendFailure?.actionHint ??
                            'Input disabled until this contact can receive DMs.'}
                        </p>
                      ) : sendFailureDraftMode ? (
                        <p className="mt-1 px-2 text-[10px] font-semibold text-red-700 dark:text-red-300">
                          {sendError || sendFailure?.actionHint}
                          {!sendError && sendNowBlockedForPeer
                            ? ''
                            : !sendError && composerLocked
                              ? ' Draft is locked until you press Edit.'
                              : !sendError
                                ? ' Edit the draft if needed, then Send now.'
                                : ''}
                        </p>
                      ) : selectedEta && selectedScheduledAt ? (
                        <p className="mt-1 px-2 text-[10px] font-semibold text-[#4527a0] dark:text-[#d8b4fe]">
                          {selectedEta.label}
                          {selectedEta.absolute ? ` · ${selectedEta.absolute}` : ''}
                        </p>
                      ) : suggestedEta && suggestedSendAt ? (
                        <p className="mt-1 px-2 text-[10px] font-semibold text-[#4527a0] dark:text-[#d8b4fe]">
                          Next {selected.channel === 'telegram' ? 'Telegram' : 'WhatsApp'} window{' '}
                          {suggestedEta.label}
                          {suggestedEta.absolute ? ` · ${suggestedEta.absolute}` : ''}
                        </p>
                      ) : draftGenerating ? (
                        <p className="mt-1 px-2 text-[10px] text-[var(--muted)]">
                          Writing a reply and queuing it for your{' '}
                          {selected.channel === 'telegram' ? 'Telegram' : 'WhatsApp'} window…
                        </p>
                      ) : (
                        <p className="mt-1 px-2 text-[10px] text-[var(--muted)]">
                          {composerEditing
                            ? 'Send is held until you finish editing.'
                            : `AI queues this for your ${selected.channel === 'telegram' ? 'Telegram' : 'WhatsApp'} window (sooner when they sound hot). Edit holds the send. Pause stops the chat.`}
                        </p>
                      )}
                      {warmNotice ? (
                        <p className="mt-1 px-2 text-[10px] font-semibold text-[#15803d] dark:text-[#4ade80]">
                          {warmNotice}
                        </p>
                      ) : null}
                      {sendError && !sendFailureDraftMode ? (
                        <p className="mt-1 px-2 text-[10px] font-semibold text-red-600">{sendError}</p>
                      ) : null}
                      {showOutboundActions ? (
                        <div className="mt-2 flex flex-wrap items-center justify-end gap-2 border-t border-[var(--border)] pt-2 dark:border-[#242429]">
                          {composerEditing ? (
                            <button
                              type="button"
                              onClick={() => {
                                setDraft(
                                  selected.autoReply?.draft || selected.currentDraft || draft,
                                )
                                setComposerEditing(false)
                                void holdOutbound(selected.id, false).catch(() => undefined)
                              }}
                              className="rounded-full border border-[var(--border)] px-3 py-1.5 text-[11px] font-bold dark:border-[#333]"
                            >
                              Cancel
                            </button>
                          ) : null}
                          {canWarmPeer && !composerEditing ? (
                            <button
                              type="button"
                              disabled={draftGenerating || sendBusy || warmBusy}
                              onClick={() => void prepareTelegramContact()}
                              className="rounded-full border border-red-300 px-3 py-1.5 text-[11px] font-bold text-red-800 disabled:opacity-40 dark:border-red-800 dark:text-red-200"
                            >
                              {warmBusy ? 'Preparing…' : 'Prepare contact'}
                            </button>
                          ) : null}
                          <button
                            type="button"
                            disabled={draftGenerating || sendBusy || sendFailureBlocksComposer}
                            onClick={() => {
                              if (composerEditing) {
                                // Peer not ready — save draft locally only, do not queue send.
                                if (sendNowBlockedForPeer) {
                                  setComposerEditing(false)
                                  void holdOutbound(selected.id, false).catch(() => undefined)
                                  return
                                }
                                void queueOrSendReply('schedule')
                                return
                              }
                              void holdOutbound(selected.id, true)
                                .then(() => setComposerEditing(true))
                                .catch((caught: unknown) => {
                                  setSendError(
                                    caught instanceof Error
                                      ? caught.message
                                      : 'Could not hold the send.',
                                  )
                                })
                            }}
                            className="rounded-full border border-[var(--border)] px-3 py-1.5 text-[11px] font-bold disabled:opacity-40 dark:border-[#333]"
                          >
                            {composerEditing
                              ? sendBusy
                                ? 'Saving…'
                                : sendNowBlockedForPeer
                                  ? 'Done'
                                  : 'Done editing'
                              : 'Edit'}
                          </button>
                          {!composerEditing ? (
                            <button
                              type="button"
                              disabled={
                                draftGenerating ||
                                sendBusy ||
                                warmBusy ||
                                !hasReplyDraftBody ||
                                sendFailureBlocksComposer ||
                                sendNowBlockedForPeer ||
                                Boolean(selected.outreachPaused)
                              }
                              onClick={() => void queueOrSendReply('now')}
                              className="rounded-full bg-[var(--ink)] px-3 py-1.5 text-[11px] font-black text-white disabled:opacity-40 dark:bg-white dark:text-[#0c0c0e]"
                              title={
                                sendNowBlockedForPeer
                                  ? 'Prepare contact first — peer is not ready to DM'
                                  : undefined
                              }
                            >
                              {sendBusy ? 'Sending…' : 'Send now'}
                            </button>
                          ) : null}
                        </div>
                      ) : null}
                    </div>
                  ) : (
                    <div className="pt-2">
                      <textarea
                        value={noteText}
                        onChange={(event) => setNoteText(event.target.value)}
                        rows={2}
                        placeholder="Add an internal note only your team can see…"
                        className="w-full resize-none bg-transparent px-2 text-xs outline-none"
                      />
                      <div className="mt-1 flex justify-end border-t border-[var(--border)] pt-1 dark:border-[#242429]">
                        <button
                          type="button"
                          disabled={noteBusy || !noteText.trim()}
                          onClick={() => void saveNote()}
                          className="rounded-full bg-[var(--ink)] px-4 py-1.5 text-xs font-black text-white disabled:opacity-40 dark:bg-white dark:text-[#0c0c0e]"
                        >
                          {noteBusy ? 'Saving…' : 'Save Internal Note'}
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </footer>
          </>
        ) : (
          <div className="flex flex-1 items-center justify-center p-8">
            <EmptyState
              icon={<Inbox size={22} strokeWidth={1.75} />}
              title="Pick a thread"
              body="Select a conversation from the left to open the thread."
              accent="warm"
            />
          </div>
        )}
      </section>

      {/* COLUMN 3 — lead data */}
      {detailsOpen && selected ? (
        <LeadInfoPanel
          lead={selected}
          onClose={() => setDetailsOpen(false)}
          onUpdated={() => void mutate()}
        />
      ) : null}
    </div>
  )
}

export default function InboxPage() {
  return (
    <Shell>
      <Suspense
        fallback={
          <div className="flex h-full w-full items-center justify-center p-8 text-xs text-[var(--muted)]">
            Loading inbox…
          </div>
        }
      >
        <InboxContent />
      </Suspense>
    </Shell>
  )
}

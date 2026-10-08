'use client'

import { Suspense, useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import { Inbox, MessageSquareText, MessagesSquare, SendHorizontal } from 'lucide-react'
import useSWR, { useSWRConfig } from 'swr'
import { Shell } from '@/components/signalroom/shell'
import { classNames, type InboxFilterTab } from '@/components/signalroom/ui'
import { LeadInfoPanel } from '@/components/inbox/lead-info-panel'
import { ThreadBubble } from '@/components/inbox/thread-bubble'
import { ThreadLabelMenu, ThreadLabelPill } from '@/components/inbox/thread-label-menu'
import { SendEtaChip } from '@/components/schedule/send-eta-chip'
import { EmptyState } from '@/components/ui/empty-state'
import { ProfileAvatar } from '@/components/ui/profile-avatar'
import { readApiEnvelope } from '@/lib/http/envelope'
import { formatSendEta } from '@/lib/schedule/format-send-eta'
import type { ThreadLabel } from '@/lib/schemas'

type LeadRow = {
  id: string
  name: string
  role?: string
  company?: string
  bio?: string
  status?: string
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
  lastMessage?: string
  preview?: string
  timestamp?: string
  currentDraft?: string
  threadLabel?: string
  listenerName?: string
  source?: string
  starred?: boolean
  unread?: boolean
  notes?: Array<{ id: string; author: string; text: string; time: string }>
  autoReply?: {
    scheduledAt: string
    draft: string
  }
  messages?: Array<{
    id: string
    sender: string
    text: string
    time: string
    status?: string
    deletedAt?: string
  }>
}

type InboxPayload = {
  leads: LeadRow[]
  nav?: {
    inboxUnread: number
    queuedOutbound: number
  }
}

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
    return { leads: [], nav: { inboxUnread: 0, queuedOutbound: 0 } }
  }
  const data = envelope.data as InboxPayload
  return {
    // Keep sibling fields (workspace, listeners, nav) so Shell's shared SWR cache stays intact.
    ...data,
    leads: data.leads ?? [],
    nav: {
      inboxUnread: data.nav?.inboxUnread ?? 0,
      queuedOutbound: data.nav?.queuedOutbound ?? 0,
    },
  }
}

function tabEmptyCopy(tab: InboxFilterTab): {
  icon: typeof Inbox
  title: string
  body: string
  hint: string
} {
  if (tab === 'sent') {
    return {
      icon: SendHorizontal,
      title: 'Nothing sent yet',
      body: 'Approved first DMs from a listener land here under Sent.',
      hint: 'Approve a lead on the listen page to start a thread.',
    }
  }
  if (tab === 'got-reply') {
    return {
      icon: MessagesSquare,
      title: 'No replies yet',
      body: 'When a lead replies and you’ve answered last, threads show up here.',
      hint: 'Waiting on inbound 1:1 replies after outreach.',
    }
  }
  return {
    icon: Inbox,
    title: 'Inbox is clear',
    body: 'Threads that need your reply (lead spoke last) appear in this list.',
    hint: 'Outreach starts from the listener Mind → approve → Sent.',
  }
}

function InboxContent() {
  const searchParams = useSearchParams()
  const tabParam = searchParams.get('tab')
  const tab: InboxFilterTab =
    tabParam === 'sent' ? 'sent' : tabParam === 'got-reply' ? 'got-reply' : 'needs-reply'
  const { mutate: globalMutate } = useSWRConfig()
  const { data, isLoading, mutate } = useSWR('/api/workspace', fetchInbox, {
    refreshInterval: (latest) => {
      const rows = latest?.leads ?? []
      if (rows.some((lead) => !lead.avatarUrl && !lead.profileSyncedAt)) return 15_000
      // Poll while a windowed send is due so the thread flips from queued → delivered.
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
  const [labelFilter, setLabelFilter] = useState<'all' | ThreadLabel>('all')
  const [detailsOpen, setDetailsOpen] = useState(true)
  const leads = useMemo(() => {
    const rows = data?.leads ?? []
    return rows.filter((lead) => {
      if ((lead.inboxStatus ?? 'needs-reply') !== tab) return false
      if (labelFilter !== 'all' && (lead.threadLabel ?? '') !== labelFilter) return false
      return true
    })
  }, [data?.leads, tab, labelFilter])
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const selected = leads.find((lead) => lead.id === selectedId) ?? null
  const [directionDraft, setDirectionDraft] = useState('')
  const [approveBusy, setApproveBusy] = useState(false)
  const [approveError, setApproveError] = useState<string | null>(null)
  const now = useNowTick()

  async function selectThread(lead: LeadRow) {
    setSelectedId(lead.id)
    setDirectionDraft(lead.outreachDirection ?? '')
    setApproveError(null)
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

  const pendingApproval = selected && (selected.leadApproval ?? 'pending') === 'pending'
  const selectedScheduledAt =
    !pendingApproval && (selected?.messages ?? []).length === 0
      ? selected?.autoReply?.scheduledAt
      : undefined
  const selectedEta = selectedScheduledAt ? formatSendEta(selectedScheduledAt, now) : null
  const listEmpty = tabEmptyCopy(tab)
  const ListEmptyIcon = listEmpty.icon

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
          draft: selected.currentDraft,
        }),
      })
      const envelope = readApiEnvelope(await response.json())
      if (!envelope?.success) {
        throw new Error(envelope?.error ?? 'Could not update approval')
      }
      setDirectionDraft('')
      await mutate()
    } catch (caught) {
      setApproveError(caught instanceof Error ? caught.message : 'Could not update approval')
    } finally {
      setApproveBusy(false)
    }
  }

  return (
    <div className="flex h-full min-h-0 flex-col">
      <header className="border-b border-[var(--border)] px-6 py-4 dark:border-[#222226]">
        <p className="status-label text-[10px] text-[var(--muted)]">Mailbox</p>
        <h1 className="mt-1 text-xl font-black tracking-tight">
          {tab === 'sent' ? 'Sent' : tab === 'got-reply' ? 'Got reply' : 'Inbox'}
        </h1>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          {(
            [
              ['needs-reply', 'Needs reply', '/inbox'],
              ['got-reply', 'Got reply', '/inbox?tab=got-reply'],
              ['sent', 'Sent', '/inbox?tab=sent'],
            ] as const
          ).map(([id, label, href]) => (
            <Link
              key={id}
              href={href}
              className={classNames(
                'rounded-full px-3 py-1 text-[11px] font-bold transition',
                tab === id
                  ? 'bg-[var(--yellow)] text-[var(--ink)]'
                  : 'bg-white text-[var(--muted)] dark:bg-[#161619]',
              )}
            >
              {label}
            </Link>
          ))}
          <label className="ml-auto inline-flex items-center gap-1.5 text-[11px] font-bold text-[var(--muted)]">
            Label
            <select
              value={labelFilter}
              onChange={(event) =>
                setLabelFilter(event.target.value as 'all' | ThreadLabel)
              }
              className="rounded-full border border-[var(--border)] bg-white px-2 py-1 text-[11px] font-bold text-[var(--ink)] dark:border-[#222226] dark:bg-[#161619] dark:text-white"
            >
              <option value="all">All</option>
              {(
                [
                  'Hot',
                  'Reply scheduled',
                  'Demo Booked',
                  'Needs reply',
                  'Got reply',
                  'Out of office',
                  'Not interested',
                  'Sent',
                ] as ThreadLabel[]
              ).map((label) => (
                <option key={label} value={label}>
                  {label}
                </option>
              ))}
            </select>
          </label>
        </div>
      </header>

      <div
        className={classNames(
          'grid min-h-0 flex-1',
          detailsOpen && selected
            ? 'lg:grid-cols-[minmax(240px,300px)_minmax(0,1fr)_minmax(280px,320px)]'
            : 'lg:grid-cols-[minmax(240px,320px)_1fr]',
        )}
      >
        <div className="overflow-y-auto border-b border-[var(--border)] lg:border-b-0 lg:border-r dark:border-[#222226]">
          {isLoading ? (
            <div className="space-y-2 p-4" aria-busy="true" aria-label="Loading conversations">
              {Array.from({ length: 5 }).map((_, index) => (
                <div
                  key={index}
                  className="flex items-center gap-2.5 rounded-xl border border-[var(--border)] p-3 dark:border-[#222226]"
                >
                  <div className="size-9 shrink-0 animate-pulse rounded-full bg-[#ece5d8] dark:bg-[#25252d]" />
                  <div className="min-w-0 flex-1 space-y-2">
                    <div className="h-3 w-1/2 animate-pulse rounded bg-[#ece5d8] dark:bg-[#25252d]" />
                    <div className="h-2.5 w-4/5 animate-pulse rounded bg-[#ece5d8] dark:bg-[#25252d]" />
                  </div>
                </div>
              ))}
            </div>
          ) : leads.length === 0 ? (
            <EmptyState
              icon={<ListEmptyIcon size={22} strokeWidth={1.75} />}
              title={listEmpty.title}
              body={listEmpty.body}
              hint={listEmpty.hint}
              accent="warm"
            />
          ) : (
            <ul>
              {leads.map((lead) => {
                const active = selected?.id === lead.id
                const pending = (lead.leadApproval ?? 'pending') === 'pending'
                const needsAttention =
                  Boolean(lead.unread) && (lead.inboxStatus ?? 'needs-reply') === 'needs-reply'
                const scheduledAt =
                  !pending && (lead.messages ?? []).length === 0
                    ? lead.autoReply?.scheduledAt
                    : undefined
                return (
                  <li key={lead.id}>
                    <button
                      type="button"
                      onClick={() => void selectThread(lead)}
                      className={classNames(
                        'w-full border-b border-[var(--border)] px-4 py-3 text-left dark:border-[#222226]',
                        active ? 'bg-[#fff8ec] dark:bg-[#1c1c20]' : 'bg-transparent',
                      )}
                    >
                      <div className="flex items-start gap-2.5">
                        <ProfileAvatar name={lead.name} avatarUrl={lead.avatarUrl} size="md" />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-2">
                            <p
                              className={classNames(
                                'truncate text-xs',
                                needsAttention ? 'font-black' : 'font-bold',
                              )}
                            >
                              {needsAttention ? (
                                <span
                                  className="mr-1.5 inline-block size-1.5 rounded-full bg-[#f48a5b]"
                                  aria-label="Unread"
                                />
                              ) : null}
                              {lead.name}
                            </p>
                            {pending ? (
                              <span className="shrink-0 rounded-full bg-[var(--yellow)]/30 px-1.5 py-0.5 text-[9px] font-bold">
                                Approve
                              </span>
                            ) : scheduledAt ? (
                              <SendEtaChip scheduledAt={scheduledAt} now={now} className="shrink-0" />
                            ) : null}
                          </div>
                          <p className="mt-0.5 line-clamp-2 text-[11px] text-[var(--muted)]">
                            {scheduledAt
                              ? formatSendEta(scheduledAt, now).label
                              : lead.outreachDirection ||
                                lead.preview ||
                                lead.lastMessage ||
                                'No messages yet'}
                          </p>
                          <div className="mt-1.5">
                            <ThreadLabelPill label={lead.threadLabel} />
                          </div>
                        </div>
                      </div>
                    </button>
                  </li>
                )
              })}
            </ul>
          )}
        </div>

        <div className="flex min-h-0 flex-col">
          {selected ? (
            <>
              <div className="flex items-center gap-3 border-b border-[var(--border)] px-5 py-3 dark:border-[#222226]">
                <ProfileAvatar name={selected.name} avatarUrl={selected.avatarUrl} size="lg" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-black">{selected.name}</p>
                  <p className="text-[11px] text-[var(--muted)]">
                    {[selected.company, selected.channel, selected.listenerName]
                      .filter(Boolean)
                      .join(' · ') || 'WhatsApp thread'}
                    {typeof selected.intentScore === 'number'
                      ? ` · score ${selected.intentScore}`
                      : ''}
                  </p>
                  {selected.profileAbout ? (
                    <p className="mt-0.5 line-clamp-1 text-[10px] text-[var(--muted)]">
                      {selected.profileAbout}
                    </p>
                  ) : null}
                </div>
                <ThreadLabelMenu
                  leadId={selected.id}
                  value={selected.threadLabel}
                  onChanged={() => void mutate()}
                />
                <button
                  type="button"
                  onClick={() => setDetailsOpen((open) => !open)}
                  className={classNames(
                    'hidden shrink-0 rounded-full border px-3 py-1.5 text-[11px] font-extrabold lg:inline-flex',
                    detailsOpen
                      ? 'border-[#e2b72f] bg-[#fff4c9] text-[#7d5600] dark:bg-[#332608] dark:text-[#fcd34d]'
                      : 'border-[var(--border)] bg-white dark:border-[#2a2a30] dark:bg-[#161619]',
                  )}
                >
                  Lead Info
                </button>
              </div>

              {pendingApproval ? (
                <div className="space-y-3 border-b border-[var(--border)] bg-[#fff8ec] px-5 py-4 dark:border-[#222226] dark:bg-[#1c1c20]">
                  <p className="text-[10px] font-bold uppercase tracking-wide text-[var(--muted)]">
                    Approve lead · see message direction
                  </p>
                  <p className="text-xs text-[var(--muted)]">
                    Approve the person and angle — the first 1:1 queues into their local send window
                    (Schedule), not an instant blast.
                  </p>
                  {selected.signalQuote ? (
                    <blockquote className="rounded-xl border border-[var(--border)] bg-white px-3 py-2 text-[12px] dark:border-[#222226] dark:bg-[#161619]">
                      “{selected.signalQuote}”
                    </blockquote>
                  ) : null}
                  {selected.signalContext ? (
                    <p className="text-[11px] text-[var(--muted)]">{selected.signalContext}</p>
                  ) : null}
                  {(selected.reasons ?? []).length > 0 ? (
                    <ul className="list-disc space-y-1 pl-4 text-[11px] text-[var(--muted)]">
                      {selected.reasons!.map((reason) => (
                        <li key={reason}>{reason}</li>
                      ))}
                    </ul>
                  ) : null}
                  <label className="block">
                    <span className="text-[11px] font-bold">Outreach direction</span>
                    <textarea
                      value={directionDraft || selected.outreachDirection || ''}
                      onChange={(event) => setDirectionDraft(event.target.value)}
                      rows={3}
                      placeholder="e.g. Fleet ops owner — reference late POD proof from Tuesday, ask how they assign riders today."
                      className="mt-1 w-full resize-none rounded-xl border border-[var(--border)] bg-white px-3 py-2 text-xs outline-none dark:border-[#222226] dark:bg-[#161619]"
                    />
                  </label>
                  {approveError ? <p className="text-[11px] text-red-600">{approveError}</p> : null}
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={approveBusy}
                      aria-busy={approveBusy}
                      onClick={() => void approveLead('approved')}
                      className="inline-flex items-center gap-1.5 rounded-full bg-[var(--yellow)] px-4 py-2 text-[11px] font-bold text-[var(--ink)] disabled:opacity-50"
                    >
                      {approveBusy ? 'Scheduling…' : 'Approve & schedule'}
                    </button>
                    <button
                      type="button"
                      disabled={approveBusy}
                      aria-busy={approveBusy}
                      onClick={() => void approveLead('skipped')}
                      className="rounded-full border border-[var(--border)] px-4 py-2 text-[11px] font-bold disabled:opacity-50 dark:border-[#222226]"
                    >
                      Skip
                    </button>
                  </div>
                </div>
              ) : selected.outreachDirection ? (
                <div className="border-b border-[var(--border)] px-5 py-3 text-[11px] text-[var(--muted)] dark:border-[#222226]">
                  <span className="font-bold text-[var(--ink)] dark:text-white">Direction: </span>
                  {selected.outreachDirection}
                </div>
              ) : null}

              <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4 custom-scrollbar sm:px-6">
                {(selected.messages ?? []).length === 0 ? (
                  <div className="flex flex-1 flex-col items-center justify-center gap-3 py-8">
                    {selectedEta && selectedScheduledAt ? (
                      <SendEtaChip scheduledAt={selectedScheduledAt} now={now} />
                    ) : null}
                    <EmptyState
                      icon={<MessageSquareText size={22} strokeWidth={1.75} />}
                      title={
                        pendingApproval
                          ? 'Waiting on approval'
                          : selectedEta
                            ? selectedEta.kind === 'due'
                              ? 'Sending soon'
                              : 'Queued for send window'
                            : 'No messages yet'
                      }
                      body={
                        pendingApproval
                          ? 'Approve the lead to queue the first 1:1 into the local send window.'
                          : selectedEta
                            ? `${selectedEta.label}. The message appears here after the channel accepts the send.`
                            : 'Outreach and replies for this thread will show up here.'
                      }
                      hint={
                        (selected.autoReply?.draft || selected.currentDraft)
                          ? `Draft: “${(selected.autoReply?.draft || selected.currentDraft || '').slice(0, 72)}${(selected.autoReply?.draft || selected.currentDraft || '').length > 72 ? '…' : ''}”`
                          : undefined
                      }
                      accent="warm"
                    />
                  </div>
                ) : (
                  <div className="mx-auto max-w-[840px] space-y-3.5">
                    <div className="relative my-2 flex items-center justify-center">
                      <div className="absolute inset-0 flex items-center">
                        <div className="w-full border-t border-[var(--border)] dark:border-[#242429]" />
                      </div>
                      <span className="relative rounded-full bg-[#f4eee3] px-3 py-0.5 text-[9px] font-extrabold uppercase tracking-wider text-[var(--muted)] dark:bg-[#1a1a20] dark:text-[#8c8c9a]">
                        {selected.channel === 'telegram' ? 'Telegram' : 'WhatsApp'} conversation
                      </span>
                    </div>
                    {(selected.messages ?? []).map((message) => (
                      <ThreadBubble key={message.id} message={message} />
                    ))}
                  </div>
                )}
              </div>
            </>
          ) : (
            <div className="flex flex-1 items-center justify-center px-6">
              <EmptyState
                icon={<MessagesSquare size={24} strokeWidth={1.75} />}
                title={leads.length === 0 ? 'No conversation open' : 'Select a conversation'}
                body={
                  leads.length === 0
                    ? 'When a thread appears in the list, open it here to read and approve.'
                    : 'Pick someone on the left to read the thread and manage outreach.'
                }
                accent="neutral"
              />
            </div>
          )}
        </div>

        {detailsOpen && selected ? (
          <LeadInfoPanel
            lead={selected}
            onClose={() => setDetailsOpen(false)}
            onUpdated={() => void mutate()}
          />
        ) : null}
      </div>
    </div>
  )
}

export default function InboxPage() {
  return (
    <Shell>
      <Suspense
        fallback={
          <div className="flex flex-1 items-center justify-center p-6">
            <EmptyState
              icon={<Inbox size={22} strokeWidth={1.75} />}
              title="Loading inbox…"
              body="Pulling your conversations."
              accent="warm"
              compact
            />
          </div>
        }
      >
        <InboxContent />
      </Suspense>
    </Shell>
  )
}

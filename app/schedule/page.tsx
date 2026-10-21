'use client'

import useSWR, { useSWRConfig } from 'swr'
import { CalendarClock, Clock3, Loader2, MapPin, RefreshCw, X } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { Shell } from '@/components/signalroom/shell'
import { classNames } from '@/components/signalroom/ui'
import { SendEtaChip, SendEtaLine } from '@/components/schedule/send-eta-chip'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import { EmptyState } from '@/components/ui/empty-state'
import { readApiEnvelope } from '@/lib/http/envelope'
import type { ScheduledSend, SendWindow, WorkspaceSchedule } from '@/lib/schemas'

type SchedulePayload = {
  schedule: WorkspaceSchedule
  queued: ScheduledSend[]
  recent: ScheduledSend[]
}

async function fetchSchedule(): Promise<SchedulePayload | null> {
  const response = await fetch('/api/workspace/schedule', { cache: 'no-store' })
  const envelope = readApiEnvelope(await response.json())
  if (!envelope?.success || !envelope.data || typeof envelope.data !== 'object') return null
  return envelope.data as SchedulePayload
}

const DAY_LABELS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']

export default function SchedulePage() {
  const { mutate: globalMutate } = useSWRConfig()
  const { data, isLoading, error, mutate } = useSWR('workspace-schedule', fetchSchedule, {
    refreshInterval: (latest) => {
      const queued = latest?.queued ?? []
      // Poll while something is due so the queue can drain after workflow/cron deliver.
      return queued.some((row) => Date.parse(row.notBefore) <= Date.now()) ? 20_000 : 0
    },
    onSuccess: () => {
      void globalMutate('/api/workspace')
    },
  })
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState<string | null>(null)
  const [draftWindows, setDraftWindows] = useState<SendWindow[] | null>(null)
  const [now, setNow] = useState(() => new Date())
  const [cancelingId, setCancelingId] = useState<string | null>(null)
  const [clearQueueOpen, setClearQueueOpen] = useState(false)
  const [clearingQueue, setClearingQueue] = useState(false)
  const [cancelError, setCancelError] = useState<string | null>(null)

  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 30_000)
    return () => window.clearInterval(id)
  }, [])

  const windows = draftWindows ?? data?.schedule.windows ?? []
  const dirty = Boolean(draftWindows)

  const queuedSorted = useMemo(
    () => [...(data?.queued ?? [])].sort((a, b) => Date.parse(a.notBefore) - Date.parse(b.notBefore)),
    [data?.queued],
  )

  async function save() {
    if (!draftWindows || !data) return
    setSaving(true)
    setSaveError(null)
    try {
      const response = await fetch('/api/workspace/schedule', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          windows: draftWindows,
          staggerMinutes: data.schedule.staggerMinutes,
        }),
      })
      const envelope = readApiEnvelope(await response.json())
      if (!envelope?.success) {
        throw new Error(envelope?.error ?? 'Could not save schedule')
      }
      setDraftWindows(null)
      await mutate()
    } catch (caught) {
      setSaveError(caught instanceof Error ? caught.message : 'Could not save schedule')
    } finally {
      setSaving(false)
    }
  }

  function updateWindow(id: string, patch: Partial<SendWindow>) {
    const base = draftWindows ?? data?.schedule.windows ?? []
    setDraftWindows(base.map((row) => (row.id === id ? { ...row, ...patch } : row)))
  }

  async function cancelSend(sendId: string) {
    if (cancelingId || clearingQueue) return
    setCancelingId(sendId)
    setCancelError(null)
    try {
      const response = await fetch('/api/workspace/schedule/cancel', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sendId }),
      })
      const envelope = readApiEnvelope(await response.json())
      if (!response.ok || !envelope?.success) {
        throw new Error(envelope?.error ?? 'Could not stop this send.')
      }
      await mutate()
      void globalMutate('/api/workspace')
    } catch (caught) {
      setCancelError(caught instanceof Error ? caught.message : 'Could not stop this send.')
    } finally {
      setCancelingId(null)
    }
  }

  async function clearQueue() {
    if (clearingQueue) return
    setClearingQueue(true)
    setCancelError(null)
    try {
      const response = await fetch('/api/workspace/schedule/cancel', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ all: true, reason: 'Queue cleared — fresh start' }),
      })
      const envelope = readApiEnvelope(await response.json())
      if (!response.ok || !envelope?.success) {
        throw new Error(envelope?.error ?? 'Could not clear the queue.')
      }
      setClearQueueOpen(false)
      await mutate()
      void globalMutate('/api/workspace')
    } catch (caught) {
      setCancelError(caught instanceof Error ? caught.message : 'Could not clear the queue.')
    } finally {
      setClearingQueue(false)
    }
  }

  return (
    <Shell>
      <div className="flex h-full flex-col overflow-y-auto">
        <header className="border-b border-[var(--border)] px-6 py-5 dark:border-[#222226]">
          <p className="status-label text-[10px] text-[var(--muted)]">Setup</p>
          <div className="mt-1 flex flex-wrap items-end justify-between gap-3">
            <div>
              <h1 className="text-2xl font-black tracking-tight">Sending schedule</h1>
              <p className="mt-1 max-w-xl text-xs text-[var(--muted)]">
                Quiet hours by market timezone. Approved Mind outreach runs as durable Workflows that
                sleep until these windows — never a cold blast at 2am local.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => void mutate()}
                className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border)] px-3 py-1.5 text-[11px] font-bold dark:border-[#333]"
              >
                <RefreshCw size={12} /> Refresh
              </button>
              {dirty ? (
                <button
                  type="button"
                  disabled={saving}
                  aria-busy={saving}
                  onClick={() => void save()}
                  className="inline-flex items-center gap-1.5 rounded-full bg-[var(--ink)] px-3 py-1.5 text-[11px] font-black text-white disabled:opacity-50 dark:bg-white dark:text-[#111114]"
                >
                  {saving ? <Loader2 size={12} className="animate-spin" /> : null}
                  Save windows
                </button>
              ) : null}
            </div>
          </div>
        </header>

        <div className="mx-auto w-full max-w-3xl space-y-6 px-6 py-6">
          {isLoading ? (
            <p className="inline-flex items-center gap-2 text-xs text-[var(--muted)]">
              <Loader2 className="size-3.5 animate-spin" /> Loading schedule…
            </p>
          ) : null}
          {error || (!isLoading && !data) ? (
            <EmptyState
              icon={<CalendarClock size={22} />}
              title="Could not load schedule"
              body="Try refreshing. New workspaces get windows from covered geographies during onboarding."
            />
          ) : null}
          {saveError || cancelError ? (
            <p className="rounded-xl bg-red-50 px-3 py-2 text-[11px] text-red-700 dark:bg-red-950/40 dark:text-red-200">
              {cancelError ?? saveError}
            </p>
          ) : null}

          {data ? (
            <>
              <section className="space-y-3">
                <div className="flex items-center gap-2">
                  <MapPin size={14} className="text-[#f48a5b]" />
                  <h2 className="text-sm font-black">Market send windows</h2>
                </div>
                <p className="text-[11px] text-[var(--muted)]">
                  Built from ICP geographies / markets at workspace creation. Stagger{' '}
                  <span className="font-bold text-[var(--ink)] dark:text-white">
                    {data.schedule.staggerMinutes} min
                  </span>
                  · quiet follow-up after{' '}
                  <span className="font-bold text-[var(--ink)] dark:text-white">
                    {data.schedule.quietFollowUpDays ?? 5} days
                  </span>
                  · max{' '}
                  <span className="font-bold text-[var(--ink)] dark:text-white">
                    {data.schedule.maxFollowUps ?? 2}
                  </span>{' '}
                  auto bumps if no reply. After they reply and then go quiet on our last message,
                  a short nudge waits{' '}
                  <span className="font-bold text-[var(--ink)] dark:text-white">
                    {data.schedule.engagedNudgeDaysAfterRead ?? 1} day
                  </span>{' '}
                  once read (or{' '}
                  <span className="font-bold text-[var(--ink)] dark:text-white">
                    {data.schedule.engagedNudgeDaysIfUnread ?? 3} days
                  </span>{' '}
                  if unread), up to{' '}
                  <span className="font-bold text-[var(--ink)] dark:text-white">
                    {data.schedule.maxEngagedNudges ?? 2}
                  </span>
                  . An internal note on that thread queues the nudge inside the next send window.
                </p>
                <ul className="space-y-3">
                  {windows.map((window) => (
                    <li
                      key={window.id}
                      className="rounded-2xl border border-[var(--border)] bg-white p-4 dark:border-[#222226] dark:bg-[#161619]"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <p className="text-sm font-black">{window.label}</p>
                          <p className="mt-0.5 font-mono text-[10px] text-[var(--muted)]">
                            {window.timeZone}
                          </p>
                        </div>
                        <div className="flex items-center gap-2 text-[11px]">
                          <label className="flex items-center gap-1 text-[var(--muted)]">
                            Start
                            <input
                              type="number"
                              min={0}
                              max={23}
                              value={window.startHour}
                              onChange={(event) =>
                                updateWindow(window.id, {
                                  startHour: Number(event.target.value),
                                })
                              }
                              className="w-14 rounded-lg border border-[var(--border)] bg-transparent px-2 py-1 text-[var(--ink)] dark:border-[#333] dark:text-white"
                            />
                          </label>
                          <label className="flex items-center gap-1 text-[var(--muted)]">
                            End
                            <input
                              type="number"
                              min={1}
                              max={24}
                              value={window.endHour}
                              onChange={(event) =>
                                updateWindow(window.id, {
                                  endHour: Number(event.target.value),
                                })
                              }
                              className="w-14 rounded-lg border border-[var(--border)] bg-transparent px-2 py-1 text-[var(--ink)] dark:border-[#333] dark:text-white"
                            />
                          </label>
                        </div>
                      </div>
                      <div className="mt-3 flex flex-wrap gap-1">
                        {DAY_LABELS.map((label, day) => {
                          const on = window.days.includes(day)
                          return (
                            <button
                              key={label}
                              type="button"
                              onClick={() => {
                                const next = on
                                  ? window.days.filter((value) => value !== day)
                                  : [...window.days, day].sort((a, b) => a - b)
                                if (next.length === 0) return
                                updateWindow(window.id, { days: next })
                              }}
                              className={classNames(
                                'rounded-full px-2.5 py-1 text-[10px] font-black',
                                on
                                  ? 'bg-[var(--ink)] text-white dark:bg-white dark:text-[#111114]'
                                  : 'border border-[var(--border)] text-[var(--muted)] dark:border-[#333]',
                              )}
                            >
                              {label}
                            </button>
                          )
                        })}
                      </div>
                    </li>
                  ))}
                </ul>
              </section>

              <section className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Clock3 size={14} className="text-[#f48a5b]" />
                    <h2 className="text-sm font-black">Queued outbound</h2>
                    <span className="rounded-full bg-[#fff3d6] px-2 py-0.5 text-[10px] font-black dark:bg-[#2a2418]">
                      {queuedSorted.length}
                    </span>
                  </div>
                  {queuedSorted.length > 0 ? (
                    <button
                      type="button"
                      disabled={clearingQueue || cancelingId !== null}
                      onClick={() => {
                        setCancelError(null)
                        setClearQueueOpen(true)
                      }}
                      className="inline-flex items-center gap-1.5 rounded-full border border-red-200 px-3 py-1.5 text-[11px] font-bold text-red-700 transition hover:bg-red-50 disabled:opacity-50 dark:border-red-900/50 dark:text-red-400 dark:hover:bg-red-950/30"
                    >
                      Clear queue
                    </button>
                  ) : null}
                </div>
                {queuedSorted.length === 0 ? (
                  <p className="rounded-2xl border border-dashed border-[var(--border)] px-4 py-6 text-center text-[11px] text-[var(--muted)] dark:border-[#2a2a30]">
                    Nothing queued. Approve people on AI Mind — they land here until their local window
                    opens.
                  </p>
                ) : (
                  <ul className="space-y-2">
                    {queuedSorted.map((send) => (
                      <li
                        key={send.id}
                        className="rounded-xl border border-[var(--border)] bg-white px-3 py-2.5 dark:border-[#222226] dark:bg-[#161619]"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex min-w-0 flex-wrap items-center gap-2">
                            <p className="font-mono text-[11px] font-bold">{send.to}</p>
                            <span className="rounded-full bg-[#ece5d8] px-1.5 py-0.5 text-[9px] font-black uppercase tracking-wide text-[var(--muted)] dark:bg-[#25252d]">
                              {send.purpose === 'follow-up'
                                ? 'Follow-up'
                                : send.purpose === 'nudge'
                                  ? 'Nudge'
                                  : send.purpose === 'manual'
                                    ? 'Reply'
                                    : 'First DM'}
                            </span>
                            <span className="rounded-full bg-[#ece5d8] px-1.5 py-0.5 text-[9px] font-black uppercase tracking-wide text-[var(--muted)] dark:bg-[#25252d]">
                              {send.status}
                            </span>
                          </div>
                          <div className="flex shrink-0 items-center gap-2">
                            <SendEtaChip scheduledAt={send.notBefore} now={now} />
                            <button
                              type="button"
                              disabled={cancelingId !== null || clearingQueue}
                              onClick={() => void cancelSend(send.id)}
                              className="inline-flex items-center gap-1 rounded-full border border-[var(--border)] px-2.5 py-1 text-[10px] font-bold text-[var(--muted)] transition hover:border-red-300 hover:text-red-700 disabled:opacity-50 dark:border-[#333] dark:hover:border-red-800 dark:hover:text-red-400"
                              title="Stop this send"
                            >
                              {cancelingId === send.id ? (
                                <Loader2 size={11} className="animate-spin" />
                              ) : (
                                <X size={11} />
                              )}
                              Stop
                            </button>
                          </div>
                        </div>
                        <SendEtaLine scheduledAt={send.notBefore} now={now} className="mt-1" />
                        <p className="mt-1 line-clamp-2 text-[11px] leading-relaxed text-[var(--muted)]">
                          {send.body}
                        </p>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            </>
          ) : null}
        </div>
      </div>

      <ConfirmDialog
        open={clearQueueOpen}
        title="Clear the outbound queue?"
        description={`Stop all ${queuedSorted.length} queued message${queuedSorted.length === 1 ? '' : 's'}. Nothing else will send from this queue until you approve new outreach.`}
        confirmLabel={clearingQueue ? 'Clearing…' : 'Clear queue'}
        tone="danger"
        busy={clearingQueue}
        error={clearQueueOpen ? cancelError : null}
        onCancel={() => {
          if (clearingQueue) return
          setClearQueueOpen(false)
          setCancelError(null)
        }}
        onConfirm={() => void clearQueue()}
      />
    </Shell>
  )
}

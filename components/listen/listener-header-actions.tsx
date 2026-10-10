'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Pause, Play, RefreshCw, Trash2 } from 'lucide-react'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import { classNames } from '@/components/signalroom/ui'
import { readApiEnvelope } from '@/lib/http/envelope'
import { describeSyncButtonLabel } from '@/lib/listeners/start-listener-sync'

export function ListenerHeaderActions({
  listenerId,
  listenerName,
  status,
  channel,
  syncState,
  syncActivelyRunning = false,
  archiveBackfillDone = null,
  onStatusChange,
  onSyncStarted,
}: {
  listenerId: string
  listenerName: string
  status: string
  channel?: 'whatsapp' | 'telegram'
  syncState?: string | null
  /** True only while the server holds the sync lock. */
  syncActivelyRunning?: boolean
  archiveBackfillDone?: boolean | null
  onStatusChange?: (status: 'active' | 'paused') => void
  onSyncStarted?: () => void
}) {
  const router = useRouter()
  const [busy, setBusy] = useState<'pause' | 'resume' | 'delete' | 'sync' | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [confirmDelete, setConfirmDelete] = useState(false)

  const canToggle = status === 'active' || status === 'paused'
  const isPaused = status === 'paused'
  const showSync = channel === 'telegram'
  const syncBusy = busy === 'sync' || syncActivelyRunning
  const syncLabel = describeSyncButtonLabel({
    syncState,
    activelyRunning: syncActivelyRunning,
    backfillDone: archiveBackfillDone,
    localBusy: busy === 'sync',
  })

  async function toggleStatus() {
    if (!canToggle || busy) return
    const next = isPaused ? 'active' : 'paused'
    setBusy(next === 'paused' ? 'pause' : 'resume')
    setError(null)
    try {
      const response = await fetch(`/api/listeners/${listenerId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: next }),
      })
      const envelope = readApiEnvelope(await response.json())
      if (!envelope?.success) {
        throw new Error(envelope?.error ?? 'Could not update listener.')
      }
      onStatusChange?.(next)
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not update listener.')
    } finally {
      setBusy(null)
    }
  }

  async function startSync() {
    if (!showSync || busy || syncBusy) return
    setBusy('sync')
    setError(null)
    try {
      const response = await fetch(`/api/listeners/${listenerId}/sync`, { method: 'POST' })
      const envelope = readApiEnvelope(await response.json())
      if (!response.ok || !envelope?.success) {
        throw new Error(envelope?.error ?? 'Could not start sync.')
      }
      onSyncStarted?.()
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not start sync.')
    } finally {
      setBusy(null)
    }
  }

  async function confirmDeleteListener() {
    if (busy === 'delete') return
    if (!listenerId) {
      setError('Missing listener id — refresh and try again.')
      return
    }
    setBusy('delete')
    setError(null)
    try {
      const response = await fetch(`/api/listeners/${listenerId}`, {
        method: 'DELETE',
        headers: { Accept: 'application/json' },
        signal: AbortSignal.timeout(55_000),
      })
      let payload: unknown = null
      try {
        payload = await response.json()
      } catch {
        throw new Error(
          response.ok
            ? 'Delete succeeded but the response was unreadable.'
            : `Could not delete listener (HTTP ${response.status}).`,
        )
      }
      const envelope = readApiEnvelope(payload)
      if (!response.ok || !envelope?.success) {
        throw new Error(envelope?.error ?? `Could not delete listener (HTTP ${response.status}).`)
      }
      setConfirmDelete(false)
      router.push('/dashboard')
      router.refresh()
    } catch (caught) {
      const message =
        caught instanceof Error && caught.name === 'TimeoutError'
          ? 'Delete timed out — the listener may still be removing. Refresh the dashboard and check.'
          : caught instanceof Error
            ? caught.message
            : 'Could not delete listener.'
      setError(message)
    } finally {
      setBusy(null)
    }
  }

  return (
    <>
      <div className="flex shrink-0 flex-col items-end gap-1.5">
        <div className="flex items-center gap-2">
          {showSync ? (
            <button
              type="button"
              disabled={busy !== null || syncActivelyRunning}
              onClick={() => void startSync()}
              title="Resume archive backfill from the last cursor (never restarts). Spinner = a pass is in-flight right now; cron continues when idle."
              className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border)] bg-white px-3 py-1.5 text-[11px] font-bold text-[var(--ink)] transition hover:bg-[#fff8ec] disabled:opacity-50 dark:border-[#222226] dark:bg-[#161619] dark:text-white dark:hover:bg-[#1c1c20]"
            >
              <RefreshCw size={12} className={syncBusy ? 'animate-spin' : undefined} />
              {syncLabel}
            </button>
          ) : null}
          {canToggle ? (
            <button
              type="button"
              disabled={busy !== null}
              onClick={() => void toggleStatus()}
              className={classNames(
                'inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[11px] font-bold transition disabled:opacity-50',
                isPaused
                  ? 'border-[var(--ink)] bg-[var(--ink)] text-white dark:border-white dark:bg-white dark:text-[#111114]'
                  : 'border-[var(--border)] bg-white text-[var(--ink)] hover:bg-[#fff8ec] dark:border-[#222226] dark:bg-[#161619] dark:text-white dark:hover:bg-[#1c1c20]',
              )}
            >
              {isPaused ? <Play size={12} /> : <Pause size={12} />}
              {busy === 'pause'
                ? 'Pausing…'
                : busy === 'resume'
                  ? 'Resuming…'
                  : isPaused
                    ? 'Resume'
                    : 'Pause'}
            </button>
          ) : null}
          <button
            type="button"
            disabled={busy !== null}
            onClick={() => {
              setError(null)
              setConfirmDelete(true)
            }}
            className="inline-flex items-center gap-1.5 rounded-full border border-red-200 bg-white px-3 py-1.5 text-[11px] font-bold text-red-700 transition hover:bg-red-50 disabled:opacity-50 dark:border-red-900/50 dark:bg-[#161619] dark:text-red-400 dark:hover:bg-red-950/30"
          >
            <Trash2 size={12} />
            Delete
          </button>
        </div>
        {error && !confirmDelete ? (
          <p className="max-w-[220px] text-right text-[10px] text-red-600">{error}</p>
        ) : null}
      </div>

      <ConfirmDialog
        open={confirmDelete}
        title="Delete this listener?"
        description={`“${listenerName}” will be removed — roster, chat, and leads from this listener. Inbox threads from other listeners stay. This cannot be undone.`}
        confirmLabel={busy === 'delete' ? 'Deleting…' : 'Delete listener'}
        tone="danger"
        busy={busy === 'delete'}
        error={confirmDelete ? error : null}
        onCancel={() => {
          if (busy === 'delete') return
          setConfirmDelete(false)
          setError(null)
        }}
        onConfirm={() => void confirmDeleteListener()}
      />
    </>
  )
}

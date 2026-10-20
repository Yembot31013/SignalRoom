'use client'

import { useCallback, useEffect, useState } from 'react'
import { Archive, Loader2, Pencil, Plus, Sparkles, X } from 'lucide-react'
import { readApiEnvelope } from '@/lib/http/envelope'
import type { Learning, LearningKind } from '@/lib/schemas'

const KINDS: LearningKind[] = [
  'qualification',
  'outreach',
  'followup',
  'exclusion',
  'role',
]

type DraftState = {
  title: string
  rule: string
  kind: LearningKind
  when: string
  doInstead: string
  scope: 'workspace' | 'listener'
}

const emptyDraft = (): DraftState => ({
  title: '',
  rule: '',
  kind: 'outreach',
  when: '',
  doInstead: '',
  scope: 'workspace',
})

type LearningsPanelProps = {
  /** When set, also show / manage listener overlays. */
  listenerId?: string
  compact?: boolean
}

export function LearningsPanel({ listenerId, compact = false }: LearningsPanelProps) {
  const [learnings, setLearnings] = useState<Learning[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [showArchived, setShowArchived] = useState(false)
  const [busy, setBusy] = useState(false)
  const [draft, setDraft] = useState<DraftState>(emptyDraft)
  const [editingId, setEditingId] = useState<string | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const params = new URLSearchParams({
        status: showArchived ? 'all' : 'active',
        scope: listenerId ? 'all' : 'workspace',
      })
      if (listenerId) params.set('listenerId', listenerId)
      const response = await fetch(`/api/workspace/learnings?${params}`)
      const envelope = readApiEnvelope(await response.json())
      if (!response.ok || !envelope?.success) {
        throw new Error(envelope?.error ?? 'Could not load learnings.')
      }
      const data = envelope.data as { learnings?: Learning[] } | null
      setLearnings(Array.isArray(data?.learnings) ? data.learnings : [])
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not load learnings.')
    } finally {
      setLoading(false)
    }
  }, [listenerId, showArchived])

  useEffect(() => {
    void load()
  }, [load])

  function startEdit(row: Learning) {
    setEditingId(row.id)
    setDraft({
      title: row.title,
      rule: row.rule,
      kind: row.kind,
      when: row.when ?? '',
      doInstead: row.doInstead ?? '',
      scope: row.scope,
    })
    setError(null)
  }

  function cancelEdit() {
    setEditingId(null)
    setDraft(emptyDraft())
  }

  async function saveLearning() {
    if (draft.title.trim().length < 3 || draft.rule.trim().length < 8) {
      setError('Add a short title and a clear rule (8+ chars).')
      return
    }
    setBusy(true)
    setError(null)
    try {
      if (editingId) {
        const row = learnings.find((item) => item.id === editingId)
        const response = await fetch('/api/workspace/learnings', {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            learningId: editingId,
            title: draft.title.trim(),
            rule: draft.rule.trim(),
            kind: draft.kind,
            when: draft.when.trim() || '',
            doInstead: draft.doInstead.trim() || '',
            ...(row?.listenerId ? { listenerId: row.listenerId } : {}),
          }),
        })
        const envelope = readApiEnvelope(await response.json())
        if (!response.ok || !envelope?.success) {
          throw new Error(envelope?.error ?? 'Could not update learning.')
        }
        cancelEdit()
      } else {
        const response = await fetch('/api/workspace/learnings', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            title: draft.title.trim(),
            rule: draft.rule.trim(),
            kind: draft.kind,
            scope: draft.scope === 'listener' && listenerId ? 'listener' : 'workspace',
            ...(draft.scope === 'listener' && listenerId ? { listenerId } : {}),
            ...(draft.when.trim() ? { when: draft.when.trim() } : {}),
            ...(draft.doInstead.trim() ? { doInstead: draft.doInstead.trim() } : {}),
          }),
        })
        const envelope = readApiEnvelope(await response.json())
        if (!response.ok || !envelope?.success) {
          throw new Error(envelope?.error ?? 'Could not save learning.')
        }
        setDraft(emptyDraft())
      }
      await load()
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not save learning.')
    } finally {
      setBusy(false)
    }
  }

  async function archive(id: string, rowListenerId?: string) {
    setBusy(true)
    setError(null)
    try {
      const response = await fetch('/api/workspace/learnings', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          learningId: id,
          status: 'archived',
          ...(rowListenerId ? { listenerId: rowListenerId } : {}),
        }),
      })
      const envelope = readApiEnvelope(await response.json())
      if (!response.ok || !envelope?.success) {
        throw new Error(envelope?.error ?? 'Could not archive learning.')
      }
      if (editingId === id) cancelEdit()
      await load()
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not archive learning.')
    } finally {
      setBusy(false)
    }
  }

  const visible = showArchived
    ? learnings
    : learnings.filter((row) => row.status === 'active')

  return (
    <div className={compact ? 'space-y-3' : 'space-y-4 rounded-2xl border border-[var(--border)] bg-white p-6 dark:bg-[#161619]'}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="flex items-center gap-1.5 text-xs font-black uppercase tracking-wide text-[var(--ink)] dark:text-[#f0f0f2]">
            <Sparkles size={14} className="text-[#855400]" />
            Learnings
          </p>
          <p className="mt-1 text-[11px] text-[var(--muted)]">
            Corrections the agent remembers — workspace-wide or this group only. Overrides the brief when they conflict.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowArchived((value) => !value)}
          className="text-[10px] font-bold uppercase tracking-wide text-[var(--muted)] hover:text-[var(--ink)]"
        >
          {showArchived ? 'Hide archived' : 'Show archived'}
        </button>
      </div>

      {loading ? (
        <div className="flex items-center gap-2 text-xs text-[var(--muted)]">
          <Loader2 size={14} className="animate-spin" /> Loading…
        </div>
      ) : null}

      {error ? <p className="text-[11px] font-semibold text-red-600">{error}</p> : null}

      <ul className="space-y-2">
        {visible.map((row) => (
          <li
            key={row.id}
            className="rounded-xl border border-[var(--border)] bg-[#fffcf6] px-3 py-2.5 dark:border-[#2a2a32] dark:bg-[#1c1c20]"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="text-[10px] font-bold uppercase tracking-wide text-[var(--muted)]">
                  {row.kind} · {row.scope}
                  {row.status === 'archived' ? ' · archived' : ''}
                </p>
                <p className="mt-0.5 text-xs font-semibold text-[var(--ink)] dark:text-[#f0f0f2]">
                  {row.title}
                </p>
                <p className="mt-1 text-[11px] leading-relaxed text-[var(--muted)]">{row.rule}</p>
                {row.when ? (
                  <p className="mt-1 text-[11px] text-[var(--muted)]">When: {row.when}</p>
                ) : null}
                {row.doInstead ? (
                  <p className="mt-1 text-[11px] text-[var(--ink)] dark:text-[#e8e8ea]">
                    Do instead: {row.doInstead}
                  </p>
                ) : null}
              </div>
              {row.status === 'active' ? (
                <div className="flex shrink-0 items-center gap-0.5">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => startEdit(row)}
                    className="rounded-full p-1.5 text-[var(--muted)] hover:bg-black/5 dark:hover:bg-white/5"
                    title="Edit"
                  >
                    <Pencil size={14} />
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void archive(row.id, row.listenerId)}
                    className="rounded-full p-1.5 text-[var(--muted)] hover:bg-black/5 dark:hover:bg-white/5"
                    title="Archive"
                  >
                    <Archive size={14} />
                  </button>
                </div>
              ) : null}
            </div>
          </li>
        ))}
        {!loading && visible.length === 0 ? (
          <p className="text-[11px] text-[var(--muted)]">No active learnings yet.</p>
        ) : null}
      </ul>

      <div className="space-y-2 border-t border-[var(--border)] pt-3 dark:border-[#2a2a32]">
        <div className="flex items-center justify-between gap-2">
          <p className="text-[10px] font-bold uppercase tracking-wide text-[var(--muted)]">
            {editingId ? 'Edit learning' : 'Add learning'}
          </p>
          {editingId ? (
            <button
              type="button"
              onClick={cancelEdit}
              className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wide text-[var(--muted)] hover:text-[var(--ink)]"
            >
              <X size={12} /> Cancel
            </button>
          ) : null}
        </div>
        <input
          value={draft.title}
          onChange={(event) => setDraft((prev) => ({ ...prev, title: event.target.value }))}
          placeholder="Short title"
          className="w-full rounded-lg border border-[var(--border)] bg-transparent px-2.5 py-1.5 text-xs outline-none dark:border-[#333]"
        />
        <textarea
          value={draft.rule}
          onChange={(event) => setDraft((prev) => ({ ...prev, rule: event.target.value }))}
          placeholder="Rule the agent must follow…"
          rows={compact ? 2 : 2}
          className="w-full resize-none rounded-lg border border-[var(--border)] bg-transparent px-2.5 py-1.5 text-xs outline-none dark:border-[#333]"
        />
        {!compact ? (
          <>
            <input
              value={draft.when}
              onChange={(event) => setDraft((prev) => ({ ...prev, when: event.target.value }))}
              placeholder="When (optional)"
              className="w-full rounded-lg border border-[var(--border)] bg-transparent px-2.5 py-1.5 text-xs outline-none dark:border-[#333]"
            />
            <input
              value={draft.doInstead}
              onChange={(event) => setDraft((prev) => ({ ...prev, doInstead: event.target.value }))}
              placeholder="Do instead (optional)"
              className="w-full rounded-lg border border-[var(--border)] bg-transparent px-2.5 py-1.5 text-xs outline-none dark:border-[#333]"
            />
          </>
        ) : null}
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={draft.kind}
            onChange={(event) =>
              setDraft((prev) => ({ ...prev, kind: event.target.value as LearningKind }))
            }
            className="rounded-lg border border-[var(--border)] bg-transparent px-2 py-1 text-[11px] dark:border-[#333]"
          >
            {KINDS.map((kind) => (
              <option key={kind} value={kind}>
                {kind}
              </option>
            ))}
          </select>
          {listenerId && !editingId ? (
            <select
              value={draft.scope}
              onChange={(event) =>
                setDraft((prev) => ({
                  ...prev,
                  scope: event.target.value as 'workspace' | 'listener',
                }))
              }
              className="rounded-lg border border-[var(--border)] bg-transparent px-2 py-1 text-[11px] dark:border-[#333]"
            >
              <option value="workspace">Workspace</option>
              <option value="listener">This listener</option>
            </select>
          ) : null}
          <button
            type="button"
            disabled={busy}
            onClick={() => void saveLearning()}
            className="inline-flex items-center gap-1 rounded-full bg-[var(--ink)] px-3 py-1.5 text-[11px] font-bold text-white disabled:opacity-40 dark:bg-white dark:text-[#0c0c0e]"
          >
            <Plus size={12} />
            {editingId ? 'Update learning' : 'Save learning'}
          </button>
        </div>
      </div>
    </div>
  )
}

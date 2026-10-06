'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { Plus, Target } from 'lucide-react'
import useSWR from 'swr'
import { Shell } from '@/components/signalroom/shell'
import { ActionButton } from '@/components/ui/busy-control'
import type { TargetingScope } from '@/lib/schemas'

type TargetingPayload = {
  workspace: { id: string; name: string } | null
  scopes: TargetingScope[]
}

async function fetchTargeting(url: string): Promise<TargetingPayload> {
  const response = await fetch(url)
  const payload: unknown = await response.json()
  if (typeof payload !== 'object' || payload === null || !('success' in payload) || !payload.success) {
    return { workspace: null, scopes: [] }
  }
  const data = (payload as { data: TargetingPayload }).data
  return { workspace: data.workspace, scopes: data.scopes ?? [] }
}

export default function TargetingPage() {
  const { data, mutate, isLoading } = useSWR('/api/targeting', fetchTargeting)
  const [scopes, setScopes] = useState<TargetingScope[]>([])
  const [activeId, setActiveId] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [saved, setSaved] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!data?.scopes) return
    setScopes(data.scopes)
    setActiveId((current) => current ?? data.scopes[0]?.id ?? null)
  }, [data])

  const active = scopes.find((scope) => scope.id === activeId) ?? scopes[0] ?? null

  async function save() {
    if (!active) return
    setBusy(true)
    setError(null)
    try {
      const response = await fetch('/api/targeting', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(active),
      })
      const payload: unknown = await response.json()
      if (typeof payload !== 'object' || payload === null || !('success' in payload) || !payload.success) {
        throw new Error(
          payload && typeof payload === 'object' && 'error' in payload && typeof payload.error === 'string'
            ? payload.error
            : 'Could not save targeting.',
        )
      }
      await mutate()
      setSaved(true)
      setTimeout(() => setSaved(false), 1800)
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not save targeting.')
    } finally {
      setBusy(false)
    }
  }

  function updateDimension(
    key: 'geography' | 'companySize' | 'decisionMakers' | 'painTriggers' | 'negativeExclusions',
    selected: string[],
  ) {
    if (!active) return
    setScopes((prev) =>
      prev.map((scope) =>
        scope.id === active.id
          ? { ...scope, [key]: { ...scope[key], selected } }
          : scope,
      ),
    )
  }

  return (
    <Shell>
      <div className="flex h-full flex-col overflow-y-auto">
        <header className="flex items-start justify-between gap-4 border-b border-[var(--border)] px-6 py-5 dark:border-[#222226]">
          <div>
            <p className="status-label text-[10px] text-[var(--muted)]">Setup</p>
            <h1 className="mt-1 text-2xl font-black tracking-tight">Targeting</h1>
            <p className="mt-1 text-xs text-[var(--muted)]">
              Who the agent should engage — pulled from your workspace docs, editable anytime.
            </p>
          </div>
          {active ? (
            <ActionButton
              type="button"
              onClick={() => void save()}
              busy={busy}
              className="rounded-full bg-[var(--ink)] px-4 py-2 text-xs font-black text-white dark:bg-white dark:text-[#111114]"
            >
              {saved ? 'Saved' : busy ? 'Saving…' : 'Save'}
            </ActionButton>
          ) : null}
        </header>

        <div className="mx-auto w-full max-w-3xl space-y-5 px-6 py-6">
          {error ? <p className="text-xs text-red-600">{error}</p> : null}
          {isLoading ? <p className="text-xs text-[var(--muted)]">Loading targeting…</p> : null}

          {!isLoading && scopes.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[var(--border)] px-6 py-12 text-center">
              <Target size={18} className="mx-auto text-[var(--muted)]" />
              <p className="mt-3 text-sm font-black">No targeting scopes yet</p>
              <p className="mt-1 text-xs text-[var(--muted)]">
                Generate a workspace from a product URL — defaults are created from the crawl brief.
              </p>
              <Link
                href="/onboarding"
                className="mt-4 inline-flex items-center gap-1.5 text-xs font-bold underline-offset-2 hover:underline"
              >
                <Plus size={12} /> New workspace
              </Link>
            </div>
          ) : null}

          {scopes.length > 1 ? (
            <div className="flex flex-wrap gap-2">
              {scopes.map((scope) => (
                <button
                  key={scope.id}
                  type="button"
                  onClick={() => setActiveId(scope.id)}
                  className={
                    scope.id === active?.id
                      ? 'rounded-full bg-[var(--yellow)] px-3 py-1 text-[11px] font-black'
                      : 'rounded-full bg-white px-3 py-1 text-[11px] font-bold text-[var(--muted)] dark:bg-[#161619]'
                  }
                >
                  {scope.name}
                </button>
              ))}
            </div>
          ) : null}

          {active ? (
            <div className="space-y-4 rounded-2xl border border-[var(--border)] bg-white p-5 dark:border-[#222226] dark:bg-[#161619]">
              <Field
                label="Offer"
                value={active.offer ?? ''}
                onChange={(offer) =>
                  setScopes((prev) =>
                    prev.map((scope) => (scope.id === active.id ? { ...scope, offer } : scope)),
                  )
                }
              />
              <Field
                label="Customer problem"
                value={active.customerProblem ?? ''}
                onChange={(customerProblem) =>
                  setScopes((prev) =>
                    prev.map((scope) =>
                      scope.id === active.id ? { ...scope, customerProblem } : scope,
                    ),
                  )
                }
              />
              <ChipField
                label="Geography"
                values={active.geography.selected}
                onChange={(selected) => updateDimension('geography', selected)}
              />
              <ChipField
                label="Company size"
                values={active.companySize.selected}
                onChange={(selected) => updateDimension('companySize', selected)}
              />
              <ChipField
                label="Decision makers"
                values={active.decisionMakers.selected}
                onChange={(selected) => updateDimension('decisionMakers', selected)}
              />
              <ChipField
                label="Pain triggers"
                values={active.painTriggers.selected}
                onChange={(selected) => updateDimension('painTriggers', selected)}
              />
              <ChipField
                label="Exclusions"
                values={active.negativeExclusions.selected}
                onChange={(selected) => updateDimension('negativeExclusions', selected)}
              />
            </div>
          ) : null}
        </div>
      </div>
    </Shell>
  )
}

function Field({
  label,
  value,
  onChange,
}: {
  label: string
  value: string
  onChange: (value: string) => void
}) {
  return (
    <label className="block space-y-1">
      <span className="text-[10px] font-bold uppercase tracking-wide text-[var(--muted)]">{label}</span>
      <textarea
        value={value}
        onChange={(event) => onChange(event.target.value)}
        rows={2}
        className="w-full rounded-xl border border-[var(--border)] bg-transparent px-3 py-2 text-xs outline-none focus:border-[var(--ink)] dark:border-[#2a2a32]"
      />
    </label>
  )
}

function ChipField({
  label,
  values,
  onChange,
}: {
  label: string
  values: string[]
  onChange: (values: string[]) => void
}) {
  const [draft, setDraft] = useState('')
  return (
    <div className="space-y-2">
      <p className="text-[10px] font-bold uppercase tracking-wide text-[var(--muted)]">{label}</p>
      <div className="flex flex-wrap gap-1.5">
        {values.map((item) => (
          <button
            key={item}
            type="button"
            onClick={() => onChange(values.filter((value) => value !== item))}
            className="rounded-full bg-[#fff3d6] px-2.5 py-1 text-[11px] font-bold dark:bg-[#242428]"
            title="Remove"
          >
            {item} ×
          </button>
        ))}
      </div>
      <form
        className="flex gap-2"
        onSubmit={(event) => {
          event.preventDefault()
          const next = draft.trim()
          if (!next || values.includes(next)) return
          onChange([...values, next])
          setDraft('')
        }}
      >
        <input
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          placeholder={`Add ${label.toLowerCase()}`}
          className="min-w-0 flex-1 rounded-xl border border-[var(--border)] bg-transparent px-3 py-1.5 text-xs outline-none dark:border-[#2a2a32]"
        />
        <button type="submit" className="rounded-xl px-3 text-[11px] font-bold text-[var(--muted)]">
          Add
        </button>
      </form>
    </div>
  )
}

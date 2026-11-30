'use client'

import { useEffect, useState } from 'react'
import { Loader2 } from 'lucide-react'

type ListedModel = {
  id: string
  label: string
  provider: string
  costTier: string
  description: string
  recommended: boolean
  enabled: boolean
  disabledReason: string | null
}

export function WorkspaceModelPicker({
  initialModelId,
}: {
  initialModelId?: string | null
}) {
  const [models, setModels] = useState<ListedModel[]>([])
  const [selected, setSelected] = useState(initialModelId ?? '')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [note, setNote] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    void (async () => {
      try {
        const response = await fetch('/api/ai/models')
        const payload: unknown = await response.json()
        if (
          typeof payload !== 'object' ||
          payload === null ||
          !('success' in payload) ||
          !payload.success ||
          !('data' in payload)
        ) {
          throw new Error('Could not load models.')
        }
        const data = payload.data as {
          models: ListedModel[]
          defaultModelId: string
        }
        setModels(data.models)
        setSelected(initialModelId || data.defaultModelId)
      } catch (caught) {
        setError(caught instanceof Error ? caught.message : 'Could not load models.')
      } finally {
        setLoading(false)
      }
    })()
  }, [initialModelId])

  async function save(nextId: string) {
    setSaving(true)
    setError(null)
    setNote(null)
    try {
      const response = await fetch('/api/workspace/model', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ defaultModelId: nextId }),
      })
      const payload: unknown = await response.json()
      if (
        typeof payload !== 'object' ||
        payload === null ||
        !('success' in payload) ||
        !payload.success
      ) {
        const message =
          payload &&
          typeof payload === 'object' &&
          'error' in payload &&
          typeof payload.error === 'string'
            ? payload.error
            : 'Could not save model.'
        throw new Error(message)
      }
      setSelected(nextId)
      setNote('Default model saved for this workspace.')
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not save model.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <section className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="status-label text-[10px] text-[var(--muted)]">AI provider</p>
          <h2 className="mt-1 text-sm font-black tracking-tight">Default model</h2>
          <p className="mt-1 text-xs text-[var(--muted)]">
            Put multiple provider keys in env to unlock choices. Gemini Flash is the cheap
            recommended start. Listeners can override this later.
          </p>
        </div>
        {saving || loading ? <Loader2 className="h-4 w-4 animate-spin text-[var(--muted)]" /> : null}
      </div>

      {loading ? (
        <p className="mt-4 text-xs text-[var(--muted)]">Loading models…</p>
      ) : (
        <label className="mt-4 block">
          <span className="sr-only">Default AI model</span>
          <select
            className="w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm"
            value={selected}
            disabled={saving}
            onChange={(event) => {
              void save(event.target.value)
            }}
          >
            {models.map((model) => (
              <option key={model.id} value={model.id} disabled={!model.enabled}>
                {model.label}
                {model.recommended ? ' · recommended' : ''}
                {` · ${model.costTier}`}
                {!model.enabled ? ' · needs API key' : ''}
              </option>
            ))}
          </select>
        </label>
      )}

      {selected ? (
        <p className="mt-2 text-[11px] text-[var(--muted)]">
          {models.find((model) => model.id === selected)?.description}
        </p>
      ) : null}
      {note ? <p className="mt-2 text-[11px] font-medium text-emerald-600">{note}</p> : null}
      {error ? <p className="mt-2 text-[11px] font-medium text-red-500">{error}</p> : null}
    </section>
  )
}

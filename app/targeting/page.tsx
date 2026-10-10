'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import {
  Building2,
  Check,
  ChevronDown,
  ExternalLink,
  MapPin,
  Plus,
  RotateCcw,
  Save,
  Sparkles,
  Target,
  Users,
  X,
  Zap,
} from 'lucide-react'
import useSWR from 'swr'
import { Shell } from '@/components/signalroom/shell'
import { WhatsAppIcon, TelegramIcon } from '@/components/signalroom/channel-icons'
import { Switch } from '@/components/ui/switch'
import { readApiEnvelope } from '@/lib/http/envelope'
import { uniqueStrings } from '@/lib/listeners/targeting-brief'
import type { TargetingScope } from '@/lib/schemas'

type DimensionKey =
  | 'geography'
  | 'companySize'
  | 'decisionMakers'
  | 'painTriggers'
  | 'negativeExclusions'

type TargetingPayload = {
  workspace: { id: string; name: string } | null
  scopes: TargetingScope[]
}

type WorkspacePayload = {
  listeners: Array<{ id: string; slug: string; name: string; channel: 'whatsapp' | 'telegram' }>
}

async function fetchTargeting(url: string): Promise<TargetingPayload> {
  const response = await fetch(url)
  const envelope = readApiEnvelope(await response.json())
  if (!envelope?.success || envelope.data === null || typeof envelope.data !== 'object') {
    return { workspace: null, scopes: [] }
  }
  const data = envelope.data as TargetingPayload
  return { workspace: data.workspace, scopes: data.scopes ?? [] }
}

async function fetchWorkspace(url: string): Promise<WorkspacePayload> {
  const response = await fetch(url)
  const envelope = readApiEnvelope(await response.json())
  if (!envelope?.success || envelope.data === null || typeof envelope.data !== 'object') {
    return { listeners: [] }
  }
  const data = envelope.data as { listeners?: WorkspacePayload['listeners'] }
  return { listeners: data.listeners ?? [] }
}

export default function TargetingPage() {
  const { data, isLoading } = useSWR('/api/targeting', fetchTargeting)
  const { data: workspaceData } = useSWR('/api/workspace', fetchWorkspace)
  const [scopes, setScopes] = useState<TargetingScope[]>([])
  const [activeScopeId, setActiveScopeId] = useState<string | null>(null)
  const [dropdownOpen, setDropdownOpen] = useState(false)
  const [savedSuccess, setSavedSuccess] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const [newGeoInput, setNewGeoInput] = useState('')
  const [showAddGeo, setShowAddGeo] = useState(false)
  const [newSizeInput, setNewSizeInput] = useState('')
  const [showAddSize, setShowAddSize] = useState(false)
  const [newRoleInput, setNewRoleInput] = useState('')
  const [showAddRole, setShowAddRole] = useState(false)
  const [newPainInput, setNewPainInput] = useState('')
  const [showAddPain, setShowAddPain] = useState(false)
  const [newExclusionInput, setNewExclusionInput] = useState('')
  const [showAddExclusion, setShowAddExclusion] = useState(false)

  useEffect(() => {
    if (!data?.scopes) return
    setScopes(data.scopes)
    setActiveScopeId((current) => current ?? data.scopes[0]?.id ?? null)
  }, [data])

  const activeScope = scopes.find((scope) => scope.id === activeScopeId) ?? scopes[0] ?? null
  const listeners = workspaceData?.listeners ?? []
  const linkedListener = activeScope?.listenerId
    ? listeners.find((listener) => listener.id === activeScope.listenerId)
    : null

  function handleRemoveItem(dimension: DimensionKey, item: string) {
    if (!activeScope) return
    setScopes((prev) =>
      prev.map((scope) =>
        scope.id !== activeScope.id
          ? scope
          : {
              ...scope,
              [dimension]: {
                ...scope[dimension],
                selected: scope[dimension].selected.filter((value) => value !== item),
              },
            },
      ),
    )
  }

  function handleAddItem(dimension: DimensionKey, item: string) {
    if (!activeScope) return
    const trimmed = item.replace(/^\+\s*/, '').trim()
    if (!trimmed || activeScope[dimension].selected.includes(trimmed)) return
    setScopes((prev) =>
      prev.map((scope) =>
        scope.id !== activeScope.id
          ? scope
          : {
              ...scope,
              [dimension]: {
                ...scope[dimension],
                selected: [...scope[dimension].selected, trimmed],
              },
            },
      ),
    )
  }

  function patchActive(patch: Partial<TargetingScope>) {
    if (!activeScope) return
    setScopes((prev) =>
      prev.map((scope) => (scope.id === activeScope.id ? { ...scope, ...patch } : scope)),
    )
  }

  function handleResetToDefaults() {
    if (!activeScope || activeScope.isDefault) return
    const defaults = scopes.find((scope) => scope.isDefault)
    if (!defaults) return
    setScopes((prev) =>
      prev.map((scope) =>
        scope.id !== activeScope.id
          ? scope
          : {
              ...scope,
              bookingLink: defaults.bookingLink,
              offer: defaults.offer,
              customerProblem: defaults.customerProblem,
              exampleClients: defaults.exampleClients,
              positiveCriteria: defaults.positiveCriteria,
              geography: { ...defaults.geography },
              companySize: { ...defaults.companySize },
              decisionMakers: { ...defaults.decisionMakers },
              painTriggers: { ...defaults.painTriggers },
              negativeExclusions: { ...defaults.negativeExclusions },
            },
      ),
    )
  }

  async function handleSave() {
    if (!activeScope) return
    setBusy(true)
    setError(null)
    try {
      const response = await fetch('/api/targeting', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(activeScope),
      })
      const envelope = readApiEnvelope(await response.json())
      if (!envelope?.success) {
        throw new Error(envelope?.error ?? 'Could not save targeting.')
      }
      const savedScope =
        envelope.data &&
        typeof envelope.data === 'object' &&
        'scope' in envelope.data &&
        envelope.data.scope &&
        typeof envelope.data.scope === 'object'
          ? (envelope.data.scope as TargetingScope)
          : activeScope
      setScopes((prev) => prev.map((scope) => (scope.id === savedScope.id ? savedScope : scope)))
      setSavedSuccess(true)
      setTimeout(() => setSavedSuccess(false), 2500)
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not save targeting.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Shell>
      <div className="flex h-full min-h-0 w-full min-w-0 flex-1 flex-col overflow-y-auto overscroll-contain bg-[#fffdf8] p-6 text-[var(--ink)] custom-scrollbar dark:bg-[#0c0c0e] dark:text-[#f4f4f6] lg:p-10">
        <div className="mx-auto w-full max-w-[960px] space-y-7">
          <div className="border-b border-[var(--border)] pb-6 dark:border-[#222226]">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <span className="status-label text-[10px] text-[var(--muted)] dark:text-[#8c8c9a]">
                  Setup / Lead ICP & Intelligence
                </span>
                <h1 className="mt-1 text-2xl font-black tracking-tight text-[var(--ink)] dark:text-white">
                  Targeting
                </h1>
                <p className="mt-1 text-xs text-[var(--muted)] dark:text-[#8c8c9a]">
                  Define exact geographies, fleet sizes, decision-makers, and buying pain triggers your
                  AI agents scan for.
                </p>
              </div>

              {activeScope ? (
                <div className="flex items-center gap-2">
                  {!activeScope.isDefault ? (
                    <button
                      type="button"
                      onClick={handleResetToDefaults}
                      className="flex items-center gap-1.5 rounded-full border border-[var(--border)] bg-white px-3.5 py-2 text-xs font-bold text-[var(--muted)] shadow-2xs transition hover:bg-[#fff9eb] hover:text-[var(--ink)] dark:border-[#2a2a32] dark:bg-[#161619] dark:text-[#8c8c9a] dark:hover:bg-[#202026] dark:hover:text-white"
                    >
                      <RotateCcw size={12} />
                      <span>Inherit defaults</span>
                    </button>
                  ) : null}

                  <button
                    type="button"
                    onClick={() => void handleSave()}
                    disabled={busy}
                    className="flex items-center gap-1.5 rounded-full bg-[var(--ink)] px-5 py-2 text-xs font-black text-white shadow-xs transition hover:bg-black disabled:opacity-60 dark:bg-white dark:text-[#111114] dark:hover:bg-zinc-200"
                  >
                    {savedSuccess ? (
                      <Check size={13} className="text-[var(--yellow)] dark:text-emerald-600" />
                    ) : (
                      <Save size={13} />
                    )}
                    <span>
                      {savedSuccess ? 'Attuned & Saved' : busy ? 'Saving…' : 'Save & Re-search'}
                    </span>
                  </button>
                </div>
              ) : null}
            </div>

            {error ? <p className="mt-3 text-xs text-red-600">{error}</p> : null}
            {isLoading ? (
              <p className="mt-4 text-xs text-[var(--muted)]">Loading targeting…</p>
            ) : null}

            {!isLoading && scopes.length === 0 ? (
              <div className="mt-5 rounded-2xl border border-dashed border-[var(--border)] px-6 py-10 text-center">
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

            {activeScope ? (
              <div className="relative mt-5 inline-block">
                <button
                  type="button"
                  onClick={() => setDropdownOpen((open) => !open)}
                  className="flex items-center gap-3 rounded-xl border border-[#d6cbbc] bg-white px-4 py-2.5 text-xs font-black text-[var(--ink)] shadow-2xs transition hover:border-[var(--ink)] dark:border-[#2a2a32] dark:bg-[#161619] dark:text-white dark:hover:border-white"
                >
                  <div className="flex items-center gap-2">
                    {activeScope.isDefault ? (
                      <span className="flex size-6 items-center justify-center rounded-lg bg-[var(--yellow)] text-[10px] text-[var(--ink)]">
                        <Target size={13} />
                      </span>
                    ) : activeScope.channel === 'telegram' || linkedListener?.channel === 'telegram' ? (
                      <span className="flex size-6 items-center justify-center rounded-lg bg-[#f0f8fd] text-[#229ED9] dark:bg-sky-950/60">
                        <TelegramIcon className="size-3.5" />
                      </span>
                    ) : (
                      <span className="flex size-6 items-center justify-center rounded-lg bg-[#eefaf2] text-[#25D366] dark:bg-emerald-950/60">
                        <WhatsAppIcon className="size-3.5" />
                      </span>
                    )}
                    <span className="text-sm">{activeScope.name}</span>
                  </div>
                  <ChevronDown size={14} className="text-[var(--muted)] dark:text-[#8c8c9a]" />
                </button>

                <span className="ml-3 text-xs font-medium text-[var(--muted)] dark:text-[#8c8c9a]">
                  {activeScope.isDefault
                    ? `Used as baseline across all ${listeners.length} community listeners`
                    : `Custom group criteria override active for ${activeScope.name}`}
                </span>

                {dropdownOpen ? (
                  <div className="absolute left-0 z-40 mt-1.5 w-72 overflow-hidden rounded-xl border border-[var(--border)] bg-white p-1.5 shadow-xl ring-1 ring-black/5 dark:border-[#2a2a32] dark:bg-[#18181c]">
                    <div className="px-2.5 py-1.5 text-[10px] font-black uppercase tracking-wider text-[var(--muted)] dark:text-[#767682]">
                      Targeting Scope
                    </div>
                    {scopes.map((scope) => (
                      <button
                        key={scope.id}
                        type="button"
                        onClick={() => {
                          setActiveScopeId(scope.id)
                          setDropdownOpen(false)
                        }}
                        className={`flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-xs font-bold transition ${
                          scope.id === activeScope.id
                            ? 'bg-[#fff4c9] text-[var(--ink)] dark:bg-[#2d2613] dark:text-[#ffc93c]'
                            : 'text-[#4a453e] hover:bg-[#fffcf6] dark:text-zinc-300 dark:hover:bg-[#202028]'
                        }`}
                      >
                        <div className="flex items-center gap-2">
                          {scope.isDefault ? (
                            <span className="flex size-5 items-center justify-center rounded-md bg-[var(--yellow)] text-[9px] text-[var(--ink)]">
                              <Target size={11} />
                            </span>
                          ) : scope.channel === 'telegram' ? (
                            <TelegramIcon className="size-3.5 text-[#229ED9]" />
                          ) : (
                            <WhatsAppIcon className="size-3.5 text-[#25D366]" />
                          )}
                          <span>{scope.name}</span>
                        </div>
                        {scope.id === activeScope.id ? (
                          <Check size={12} className="text-[#855400] dark:text-[#ffc93c]" />
                        ) : null}
                      </button>
                    ))}
                  </div>
                ) : null}
              </div>
            ) : null}
          </div>

          {activeScope && !activeScope.isDefault ? (
            <div className="flex items-center justify-between rounded-xl border border-[#f5dda6] bg-[#fffbf2] p-4 text-xs dark:border-[#423419] dark:bg-[#1a1710]">
              <div className="flex items-center gap-2.5">
                <span className="flex size-7 items-center justify-center rounded-lg bg-[#ffc93c] font-black text-[var(--ink)]">
                  <Sparkles size={13} />
                </span>
                <div>
                  <p className="font-black text-[#6e4600] dark:text-[#fcd34d]">
                    Tuned for {activeScope.name}
                  </p>
                  <p className="text-[11px] text-[#8f5d00] dark:text-[#fcd34d]/80">
                    These targeting rules run independently inside this specific community environment.
                  </p>
                </div>
              </div>
              {linkedListener ? (
                <Link
                  href={`/listen/${linkedListener.slug}`}
                  className="flex items-center gap-1 rounded-full bg-[var(--ink)] px-3 py-1.5 text-[10px] font-black text-white transition hover:bg-black dark:bg-white dark:text-[#111114] dark:hover:bg-zinc-200"
                >
                  <span>Open Console</span>
                  <ExternalLink size={10} />
                </Link>
              ) : null}
            </div>
          ) : null}

          {activeScope ? (
            <>
              <div className="space-y-4">
                <div>
                  <span className="status-label text-[10px] text-[var(--muted)] dark:text-[#8c8c9a]">
                    POSITIONING
                  </span>
                  <h2 className="mt-0.5 text-sm font-black text-[var(--ink)] dark:text-white">
                    Offer, problem & booking
                  </h2>
                </div>
                <TextCard
                  label="Demo booking link"
                  value={activeScope.bookingLink ?? ''}
                  onChange={(bookingLink) => patchActive({ bookingLink })}
                  mono
                />
                <TextCard
                  label="Purpose (listener focus)"
                  value={activeScope.purpose ?? ''}
                  onChange={(purpose) => patchActive({ purpose })}
                />
                <TextCard
                  label="Your offer"
                  value={activeScope.offer ?? ''}
                  onChange={(offer) => patchActive({ offer })}
                  rows={3}
                />
                <TextCard
                  label="Customer problem"
                  value={activeScope.customerProblem ?? ''}
                  onChange={(customerProblem) => patchActive({ customerProblem })}
                  rows={3}
                />
              </div>

              <div className="space-y-4">
                <div>
                  <span className="status-label text-[10px] text-[var(--muted)] dark:text-[#8c8c9a]">
                    WHERE AND HOW BIG
                  </span>
                  <h2 className="mt-0.5 text-sm font-black text-[var(--ink)] dark:text-white">
                    Geography & Scale
                  </h2>
                </div>

                <DimensionCard
                  icon={<MapPin size={15} className="text-[#c2410c]" />}
                  title="Geography"
                  description={activeScope.geography.description}
                  selected={activeScope.geography.selected}
                  suggestions={activeScope.geography.suggestions}
                  addLabel="Add territory"
                  placeholder="e.g. Lekki Phase 1"
                  showAdd={showAddGeo}
                  draft={newGeoInput}
                  onShowAdd={setShowAddGeo}
                  onDraft={setNewGeoInput}
                  onRemove={(item) => handleRemoveItem('geography', item)}
                  onAdd={(item) => handleAddItem('geography', item)}
                />

                <DimensionCard
                  icon={<Building2 size={15} className="text-[#0277bd]" />}
                  title="Company Size & Fleet Volume"
                  description={activeScope.companySize.description}
                  selected={activeScope.companySize.selected}
                  suggestions={activeScope.companySize.suggestions}
                  addLabel="Add fleet volume"
                  placeholder="e.g. 5–25 delivery bikes"
                  showAdd={showAddSize}
                  draft={newSizeInput}
                  onShowAdd={setShowAddSize}
                  onDraft={setNewSizeInput}
                  onRemove={(item) => handleRemoveItem('companySize', item)}
                  onAdd={(item) => handleAddItem('companySize', item)}
                />
              </div>

              <div className="space-y-4">
                <div>
                  <span className="status-label text-[10px] text-[var(--muted)] dark:text-[#8c8c9a]">
                    COMMUNITY GROUP INTELLIGENCE
                  </span>
                  <h2 className="mt-0.5 text-sm font-black text-[var(--ink)] dark:text-white">
                    Decision-Makers & Intent Triggers
                  </h2>
                </div>

                <DimensionCard
                  icon={<Users size={15} className="text-[#327017]" />}
                  title="Decision-Maker Authority"
                  description={activeScope.decisionMakers.description}
                  selected={activeScope.decisionMakers.selected}
                  suggestions={activeScope.decisionMakers.suggestions}
                  addLabel="Add role"
                  placeholder="e.g. Kitchen Managing Partner"
                  showAdd={showAddRole}
                  draft={newRoleInput}
                  onShowAdd={setShowAddRole}
                  onDraft={setNewRoleInput}
                  onRemove={(item) => handleRemoveItem('decisionMakers', item)}
                  onAdd={(item) => handleAddItem('decisionMakers', item)}
                />

                <DimensionCard
                  icon={<Zap size={15} className="text-[#855400] dark:text-[#fcd34d]" />}
                  title="Pain Triggers (What AI listens for)"
                  description={activeScope.painTriggers.description}
                  selected={activeScope.painTriggers.selected}
                  suggestions={activeScope.painTriggers.suggestions}
                  addLabel="Add pain trigger"
                  placeholder="e.g. Riders stealing customer cash"
                  tone="pain"
                  showAdd={showAddPain}
                  draft={newPainInput}
                  onShowAdd={setShowAddPain}
                  onDraft={setNewPainInput}
                  onRemove={(item) => handleRemoveItem('painTriggers', item)}
                  onAdd={(item) => handleAddItem('painTriggers', item)}
                />

                <DimensionCard
                  icon={<X size={15} className="text-[#c62828] dark:text-red-400" />}
                  title="Negative Exclusions (Noise to Ignore)"
                  description={activeScope.negativeExclusions.description}
                  selected={activeScope.negativeExclusions.selected}
                  suggestions={activeScope.negativeExclusions.suggestions}
                  addLabel="Add exclusion"
                  placeholder="e.g. Real estate marketing"
                  tone="exclude"
                  showAdd={showAddExclusion}
                  draft={newExclusionInput}
                  onShowAdd={setShowAddExclusion}
                  onDraft={setNewExclusionInput}
                  onRemove={(item) => handleRemoveItem('negativeExclusions', item)}
                  onAdd={(item) => handleAddItem('negativeExclusions', item)}
                />
              </div>

              <Switch
                checked={activeScope.avoidAdmins !== false}
                onCheckedChange={(avoidAdmins) => patchActive({ avoidAdmins })}
                label="Avoid group admins"
                description="Never reach out to or score admins as leads for this project."
              />
            </>
          ) : null}
        </div>
      </div>
    </Shell>
  )
}

function TextCard({
  label,
  value,
  onChange,
  rows = 2,
  mono = false,
}: {
  label: string
  value: string
  onChange: (value: string) => void
  rows?: number
  mono?: boolean
}) {
  return (
    <div className="space-y-2 rounded-xl border border-[var(--border)] bg-white p-5 shadow-2xs dark:border-[#242429] dark:bg-[#161619] sm:p-6">
      <h3 className="text-xs font-black text-[var(--ink)] dark:text-white">{label}</h3>
      <textarea
        value={value}
        onChange={(event) => onChange(event.target.value)}
        rows={rows}
        className={`w-full rounded-xl border border-[var(--border)] bg-transparent px-3 py-2 text-xs outline-none focus:border-[var(--ink)] dark:border-[#2a2a32] ${
          mono ? 'font-mono' : ''
        }`}
      />
    </div>
  )
}

function DimensionCard({
  icon,
  title,
  description,
  selected,
  suggestions,
  addLabel,
  placeholder,
  tone = 'default',
  showAdd,
  draft,
  onShowAdd,
  onDraft,
  onRemove,
  onAdd,
}: {
  icon: React.ReactNode
  title: string
  description: string
  selected: string[]
  suggestions: string[]
  addLabel: string
  placeholder: string
  tone?: 'default' | 'pain' | 'exclude'
  showAdd: boolean
  draft: string
  onShowAdd: (value: boolean) => void
  onDraft: (value: string) => void
  onRemove: (item: string) => void
  onAdd: (item: string) => void
}) {
  const shell =
    tone === 'pain'
      ? 'border-[#f5dda6] bg-[#fffbf2] dark:border-[#423419] dark:bg-[#19150d]'
      : tone === 'exclude'
        ? 'border-[#fbd3d3] bg-[#fff5f5] dark:border-[#4a1c1c] dark:bg-[#1c1010]'
        : 'border-[var(--border)] bg-white dark:border-[#242429] dark:bg-[#161619]'

  const pill =
    tone === 'pain'
      ? 'border-[#f5dda6] bg-[#fffdf5] text-[#6e4600] dark:border-[#423419] dark:bg-[#251e12] dark:text-[#fcd34d]'
      : tone === 'exclude'
        ? 'border-[#fbd3d3] bg-white text-[#b71c1c] dark:border-[#4a1c1c] dark:bg-[#261414] dark:text-red-400'
        : 'border-[var(--border)] bg-[#f8f4ec] text-[var(--ink)] dark:border-[#2a2a32] dark:bg-[#202026] dark:text-zinc-200'

  const addBtn =
    tone === 'pain'
      ? 'border-[#dec9ab] text-[#855400] dark:border-[#423419] dark:text-[#fcd34d]'
      : tone === 'exclude'
        ? 'border-[#dec9ab] text-[#c62828] dark:border-[#4a1c1c] dark:text-red-400'
        : 'border-[#dec9ab] text-[var(--muted)] dark:border-[#383842] dark:text-[#8c8c9a]'

  const suggestion =
    tone === 'pain'
      ? 'border-[#f5dda6] bg-[#fffdf5] text-[#855400] dark:border-[#423419] dark:bg-[#20190e] dark:text-[#fcd34d]'
      : tone === 'exclude'
        ? 'border-[#fbd3d3] bg-[#fffafa] text-[#c62828] dark:border-[#4a1c1c] dark:bg-[#201212] dark:text-red-400'
        : 'border-[#e5dfd4] bg-[#fffdf9] text-[var(--muted)] dark:border-[#2a2a32] dark:bg-[#1a1a20] dark:text-zinc-400'

  return (
    <div className={`space-y-3 rounded-xl border p-5 shadow-2xs sm:p-6 ${shell}`}>
      <div className="flex items-center gap-2">
        {icon}
        <h3 className="text-xs font-black text-[var(--ink)] dark:text-white">{title}</h3>
      </div>
      {description ? (
        <p className="text-xs text-[var(--muted)] dark:text-[#8c8c9a]">{description}</p>
      ) : null}

      <div className="flex flex-wrap items-center gap-1.5 pt-1">
        {uniqueStrings(selected).map((item, index) => (
          <span
            key={`chip-${index}`}
            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-bold ${pill}`}
          >
            <span>{item}</span>
            <button type="button" onClick={() => onRemove(item)} className="opacity-70 hover:opacity-100">
              <X size={11} />
            </button>
          </span>
        ))}

        {showAdd ? (
          <div className="flex items-center gap-1">
            <input
              value={draft}
              onChange={(event) => onDraft(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter') {
                  onAdd(draft)
                  onDraft('')
                  onShowAdd(false)
                }
              }}
              placeholder={placeholder}
              className="rounded-full border border-[var(--border)] bg-white px-2.5 py-1 text-xs text-[var(--ink)] outline-none dark:border-[#2a2a32] dark:bg-[#1a1a20] dark:text-white"
              autoFocus
            />
            <button
              type="button"
              onClick={() => {
                onAdd(draft)
                onDraft('')
                onShowAdd(false)
              }}
              className="rounded-full bg-[var(--ink)] px-2.5 py-1 text-[10px] font-bold text-white dark:bg-white dark:text-[#111114]"
            >
              Add
            </button>
            <button
              type="button"
              onClick={() => onShowAdd(false)}
              className="text-[10px] text-[var(--muted)] dark:text-[#8c8c9a]"
            >
              Cancel
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => onShowAdd(true)}
            className={`inline-flex items-center gap-1 rounded-full border border-dashed px-3 py-1 text-xs font-bold hover:border-[var(--ink)] hover:text-[var(--ink)] dark:hover:border-white dark:hover:text-white ${addBtn}`}
          >
            <Plus size={11} /> {addLabel}
          </button>
        )}
      </div>

      {suggestions.length > 0 ? (
        <div className="flex flex-wrap items-center gap-1.5 border-t border-[#f0ebd9] pt-3 dark:border-[#242429]">
          <span className="mr-1 text-[10px] font-bold text-[var(--muted)] dark:text-[#8c8c9a]">
            Suggestions:
          </span>
          {suggestions.map((sug) => (
            <button
              key={sug}
              type="button"
              onClick={() => onAdd(sug)}
              className={`rounded-full border px-2.5 py-0.5 text-[10px] font-bold transition hover:border-[var(--ink)] hover:text-[var(--ink)] dark:hover:border-white dark:hover:text-white ${suggestion}`}
            >
              {sug}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  )
}

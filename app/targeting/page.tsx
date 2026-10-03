'use client'

import React, { useState } from 'react'
import Link from 'next/link'
import {
  Building2,
  Check,
  ChevronDown,
  ExternalLink,
  Layers,
  MapPin,
  Plus,
  Radio,
  RotateCcw,
  Save,
  Sparkles,
  Target,
  Users,
  Wrench,
  X,
  Zap,
} from 'lucide-react'
import { Shell } from '@/components/signalroom/shell'
import {
  defaultTargetingScopes,
  listeners,
  type TargetingScope,
} from '@/components/signalroom/data'
import { WhatsAppIcon, TelegramIcon } from '@/components/signalroom/channel-icons'

export default function TargetingPage() {
  const [scopes, setScopes] = useState<TargetingScope[]>(defaultTargetingScopes)
  const [activeScopeId, setActiveScopeId] = useState<string>('project-defaults')
  const [dropdownOpen, setDropdownOpen] = useState(false)
  const [savedSuccess, setSavedSuccess] = useState(false)

  // Input states for adding custom items in active scope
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

  const activeScope = scopes.find((s) => s.id === activeScopeId) ?? scopes[0]

  // Add/remove item helpers
  const handleRemoveItem = (
    dimension: 'geography' | 'companySize' | 'decisionMakers' | 'painTriggers' | 'negativeExclusions',
    item: string
  ) => {
    setScopes((prev) =>
      prev.map((s) => {
        if (s.id !== activeScopeId) return s
        return {
          ...s,
          [dimension]: {
            ...s[dimension],
            selected: s[dimension].selected.filter((i) => i !== item),
          },
        }
      })
    )
  }

  const handleAddItem = (
    dimension: 'geography' | 'companySize' | 'decisionMakers' | 'painTriggers' | 'negativeExclusions',
    item: string
  ) => {
    const trimmed = item.replace(/^\+\s*/, '').trim()
    if (!trimmed) return
    if (activeScope[dimension].selected.includes(trimmed)) return

    setScopes((prev) =>
      prev.map((s) => {
        if (s.id !== activeScopeId) return s
        return {
          ...s,
          [dimension]: {
            ...s[dimension],
            selected: [...s[dimension].selected, trimmed],
          },
        }
      })
    )
  }

  const handleSave = () => {
    setSavedSuccess(true)
    setTimeout(() => setSavedSuccess(false), 2500)
  }

  // Reset current listener targeting to Project defaults
  const handleResetToDefaults = () => {
    const defaults = scopes.find((s) => s.id === 'project-defaults')
    if (!defaults) return
    setScopes((prev) =>
      prev.map((s) => {
        if (s.id !== activeScopeId) return s
        return {
          ...s,
          geography: { ...defaults.geography },
          companySize: { ...defaults.companySize },
          decisionMakers: { ...defaults.decisionMakers },
          painTriggers: { ...defaults.painTriggers },
          negativeExclusions: { ...defaults.negativeExclusions },
        }
      })
    )
  }

  return (
    <Shell>
      <div className="flex h-full w-full min-h-0 min-w-0 flex-1 flex-col overflow-y-auto bg-[#fffdf8] dark:bg-[#0c0c0e] p-6 lg:p-10 custom-scrollbar text-[var(--ink)] dark:text-[#f4f4f6]">
        <div className="mx-auto w-full max-w-[960px] space-y-7">
          {/* Header */}
          <div className="border-b border-[var(--border)] dark:border-[#222226] pb-6">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
              <div>
                <span className="status-label text-[10px] text-[var(--muted)] dark:text-[#8c8c9a]">
                  Setup / Lead ICP & Intelligence
                </span>
                <h1 className="mt-1 text-2xl font-black tracking-tight text-[var(--ink)] dark:text-white">
                  Targeting
                </h1>
                <p className="mt-1 text-xs text-[var(--muted)] dark:text-[#8c8c9a]">
                  Define exact geographies, fleet sizes, decision-makers, and buying pain triggers your AI agents scan for.
                </p>
              </div>

              <div className="flex items-center gap-2">
                {!activeScope.isDefault && (
                  <button
                    type="button"
                    onClick={handleResetToDefaults}
                    className="flex items-center gap-1.5 rounded-full border border-[var(--border)] dark:border-[#2a2a32] bg-white dark:bg-[#161619] px-3.5 py-2 text-xs font-bold text-[var(--muted)] dark:text-[#8c8c9a] hover:text-[var(--ink)] dark:hover:text-white shadow-2xs hover:bg-[#fff9eb] dark:hover:bg-[#202026] transition"
                  >
                    <RotateCcw size={12} />
                    <span>Inherit defaults</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={handleSave}
                  className="flex items-center gap-1.5 rounded-full bg-[var(--ink)] dark:bg-white px-5 py-2 text-xs font-black text-white dark:text-[#111114] hover:bg-black dark:hover:bg-zinc-200 transition shadow-xs"
                >
                  {savedSuccess ? (
                    <Check size={13} className="text-[var(--yellow)] dark:text-emerald-600" />
                  ) : (
                    <Save size={13} />
                  )}
                  <span>{savedSuccess ? 'Attuned & Saved' : 'Save & Re-search'}</span>
                </button>
              </div>
            </div>

            {/* Scope Dropdown: Project defaults vs Individual Group Listeners */}
            <div className="relative mt-5 inline-block">
              <button
                type="button"
                onClick={() => setDropdownOpen((o) => !o)}
                className="flex items-center gap-3 rounded-xl border border-[#d6cbbc] dark:border-[#2a2a32] bg-white dark:bg-[#161619] px-4 py-2.5 text-xs font-black text-[var(--ink)] dark:text-white shadow-2xs hover:border-[var(--ink)] dark:hover:border-white transition"
              >
                <div className="flex items-center gap-2">
                  {activeScope.isDefault ? (
                    <span className="flex size-6 items-center justify-center rounded-lg bg-[var(--yellow)] text-[var(--ink)] text-[10px]">
                      <Target size={13} />
                    </span>
                  ) : activeScope.channel === 'whatsapp' ? (
                    <span className="flex size-6 items-center justify-center rounded-lg bg-[#eefaf2] dark:bg-emerald-950/60 text-[#25D366]">
                      <WhatsAppIcon className="size-3.5" />
                    </span>
                  ) : (
                    <span className="flex size-6 items-center justify-center rounded-lg bg-[#f0f8fd] dark:bg-sky-950/60 text-[#229ED9]">
                      <TelegramIcon className="size-3.5" />
                    </span>
                  )}
                  <span className="text-sm">{activeScope.name}</span>
                </div>
                <ChevronDown size={14} className="text-[var(--muted)] dark:text-[#8c8c9a]" />
              </button>

              <span className="ml-3 text-xs text-[var(--muted)] dark:text-[#8c8c9a] font-medium">
                {activeScope.isDefault
                  ? `Used as baseline across all ${listeners.length} community listeners`
                  : `Custom group criteria override active for ${activeScope.name}`}
              </span>

              {dropdownOpen && (
                <div className="absolute left-0 z-40 mt-1.5 w-72 overflow-hidden rounded-xl border border-[var(--border)] dark:border-[#2a2a32] bg-white dark:bg-[#18181c] p-1.5 shadow-xl ring-1 ring-black/5">
                  <div className="px-2.5 py-1.5 text-[10px] font-black uppercase tracking-wider text-[var(--muted)] dark:text-[#767682]">
                    Targeting Scope
                  </div>
                  {scopes.map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => {
                        setActiveScopeId(s.id)
                        setDropdownOpen(false)
                      }}
                      className={`flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-xs font-bold transition ${
                        s.id === activeScopeId
                          ? 'bg-[#fff4c9] dark:bg-[#2d2613] text-[var(--ink)] dark:text-[#ffc93c]'
                          : 'hover:bg-[#fffcf6] dark:hover:bg-[#202028] text-[#4a453e] dark:text-zinc-300'
                      }`}
                    >
                      <div className="flex items-center gap-2">
                        {s.isDefault ? (
                          <span className="flex size-5 items-center justify-center rounded-md bg-[var(--yellow)] text-[var(--ink)] text-[9px]">
                            <Target size={11} />
                          </span>
                        ) : s.channel === 'whatsapp' ? (
                          <WhatsAppIcon className="size-3.5 text-[#25D366]" />
                        ) : (
                          <TelegramIcon className="size-3.5 text-[#229ED9]" />
                        )}
                        <span>{s.name}</span>
                      </div>
                      {s.id === activeScopeId && <Check size={12} className="text-[#855400] dark:text-[#ffc93c]" />}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Scope Context Banner (if overriding specific listener) */}
          {!activeScope.isDefault && (
            <div className="flex items-center justify-between rounded-xl bg-[#fffbf2] dark:bg-[#1a1710] border border-[#f5dda6] dark:border-[#423419] p-4 text-xs">
              <div className="flex items-center gap-2.5">
                <span className="flex size-7 items-center justify-center rounded-lg bg-[#ffc93c] text-[var(--ink)] font-black">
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
              {activeScope.listenerSlug && (
                <Link
                  href={`/listen/${activeScope.listenerSlug}`}
                  className="flex items-center gap-1 rounded-full bg-[var(--ink)] dark:bg-white px-3 py-1.5 text-[10px] font-black text-white dark:text-[#111114] hover:bg-black dark:hover:bg-zinc-200 transition"
                >
                  <span>Open Console</span>
                  <ExternalLink size={10} />
                </Link>
              )}
            </div>
          )}

          {/* SECTION 1: WHERE AND HOW BIG */}
          <div className="space-y-4">
            <div>
              <span className="status-label text-[10px] text-[var(--muted)] dark:text-[#8c8c9a]">WHERE AND HOW BIG</span>
              <h2 className="text-sm font-black text-[var(--ink)] dark:text-white mt-0.5">Geography & Scale</h2>
            </div>

            {/* Geography Card */}
            <div className="rounded-xl border border-[var(--border)] dark:border-[#242429] bg-white dark:bg-[#161619] p-5 sm:p-6 shadow-2xs space-y-3">
              <div className="flex items-center gap-2">
                <MapPin size={15} className="text-[#c2410c]" />
                <h3 className="text-xs font-black text-[var(--ink)] dark:text-white">Geography</h3>
              </div>
              <p className="text-xs text-[var(--muted)] dark:text-[#8c8c9a]">
                {activeScope.geography.description}
              </p>

              {/* Selected Pills */}
              <div className="flex flex-wrap items-center gap-1.5 pt-1">
                {activeScope.geography.selected.map((item) => (
                  <span
                    key={item}
                    className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border)] dark:border-[#2a2a32] bg-[#f8f4ec] dark:bg-[#202026] px-3 py-1 text-xs font-bold text-[var(--ink)] dark:text-zinc-200"
                  >
                    <span>{item}</span>
                    <button
                      type="button"
                      onClick={() => handleRemoveItem('geography', item)}
                      className="text-[var(--muted)] dark:text-[#8c8c9a] hover:text-red-600 dark:hover:text-red-400"
                    >
                      <X size={11} />
                    </button>
                  </span>
                ))}

                {showAddGeo ? (
                  <div className="flex items-center gap-1">
                    <input
                      value={newGeoInput}
                      onChange={(e) => setNewGeoInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          handleAddItem('geography', newGeoInput)
                          setNewGeoInput('')
                          setShowAddGeo(false)
                        }
                      }}
                      placeholder="e.g. Lekki Phase 1"
                      className="rounded-full border border-[var(--border)] dark:border-[#2a2a32] bg-white dark:bg-[#1a1a20] px-2.5 py-1 text-xs text-[var(--ink)] dark:text-white outline-none"
                      autoFocus
                    />
                    <button
                      type="button"
                      onClick={() => {
                        handleAddItem('geography', newGeoInput)
                        setNewGeoInput('')
                        setShowAddGeo(false)
                      }}
                      className="rounded-full bg-[var(--ink)] dark:bg-white px-2.5 py-1 text-[10px] font-bold text-white dark:text-[#111114]"
                    >
                      Add
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowAddGeo(false)}
                      className="text-[10px] text-[var(--muted)] dark:text-[#8c8c9a]"
                    >
                      Cancel
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setShowAddGeo(true)}
                    className="inline-flex items-center gap-1 rounded-full border border-dashed border-[#dec9ab] dark:border-[#383842] px-3 py-1 text-xs font-bold text-[var(--muted)] dark:text-[#8c8c9a] hover:border-[var(--ink)] dark:hover:border-white hover:text-[var(--ink)] dark:hover:text-white"
                  >
                    <Plus size={11} /> Add territory
                  </button>
                )}
              </div>

              {/* Suggestions Chips */}
              <div className="border-t border-[#f0ebd9] dark:border-[#242429] pt-3 flex flex-wrap items-center gap-1.5">
                <span className="text-[10px] font-bold text-[var(--muted)] dark:text-[#8c8c9a] mr-1">Suggestions:</span>
                {activeScope.geography.suggestions.map((sug) => (
                  <button
                    key={sug}
                    type="button"
                    onClick={() => handleAddItem('geography', sug)}
                    className="rounded-full border border-[#e5dfd4] dark:border-[#2a2a32] bg-[#fffdf9] dark:bg-[#1a1a20] px-2.5 py-0.5 text-[10px] font-bold text-[var(--muted)] dark:text-zinc-400 hover:border-[var(--ink)] dark:hover:border-white hover:text-[var(--ink)] dark:hover:text-white transition"
                  >
                    {sug}
                  </button>
                ))}
              </div>
            </div>

            {/* Company Fleet Size Card */}
            <div className="rounded-xl border border-[var(--border)] dark:border-[#242429] bg-white dark:bg-[#161619] p-5 sm:p-6 shadow-2xs space-y-3">
              <div className="flex items-center gap-2">
                <Building2 size={15} className="text-[#0277bd]" />
                <h3 className="text-xs font-black text-[var(--ink)] dark:text-white">Company Size & Fleet Volume</h3>
              </div>
              <p className="text-xs text-[var(--muted)] dark:text-[#8c8c9a]">
                {activeScope.companySize.description}
              </p>

              {/* Selected Pills */}
              <div className="flex flex-wrap items-center gap-1.5 pt-1">
                {activeScope.companySize.selected.map((item) => (
                  <span
                    key={item}
                    className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border)] dark:border-[#2a2a32] bg-[#f8f4ec] dark:bg-[#202026] px-3 py-1 text-xs font-bold text-[var(--ink)] dark:text-zinc-200"
                  >
                    <span>{item}</span>
                    <button
                      type="button"
                      onClick={() => handleRemoveItem('companySize', item)}
                      className="text-[var(--muted)] dark:text-[#8c8c9a] hover:text-red-600 dark:hover:text-red-400"
                    >
                      <X size={11} />
                    </button>
                  </span>
                ))}

                {showAddSize ? (
                  <div className="flex items-center gap-1">
                    <input
                      value={newSizeInput}
                      onChange={(e) => setNewSizeInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          handleAddItem('companySize', newSizeInput)
                          setNewSizeInput('')
                          setShowAddSize(false)
                        }
                      }}
                      placeholder="e.g. 5–25 delivery bikes"
                      className="rounded-full border border-[var(--border)] dark:border-[#2a2a32] bg-white dark:bg-[#1a1a20] px-2.5 py-1 text-xs text-[var(--ink)] dark:text-white outline-none"
                      autoFocus
                    />
                    <button
                      type="button"
                      onClick={() => {
                        handleAddItem('companySize', newSizeInput)
                        setNewSizeInput('')
                        setShowAddSize(false)
                      }}
                      className="rounded-full bg-[var(--ink)] dark:bg-white px-2.5 py-1 text-[10px] font-bold text-white dark:text-[#111114]"
                    >
                      Add
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowAddSize(false)}
                      className="text-[10px] text-[var(--muted)] dark:text-[#8c8c9a]"
                    >
                      Cancel
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setShowAddSize(true)}
                    className="inline-flex items-center gap-1 rounded-full border border-dashed border-[#dec9ab] dark:border-[#383842] px-3 py-1 text-xs font-bold text-[var(--muted)] dark:text-[#8c8c9a] hover:border-[var(--ink)] dark:hover:border-white hover:text-[var(--ink)] dark:hover:text-white"
                  >
                    <Plus size={11} /> Add fleet volume
                  </button>
                )}
              </div>

              {/* Suggestions Chips */}
              <div className="border-t border-[#f0ebd9] dark:border-[#242429] pt-3 flex flex-wrap items-center gap-1.5">
                <span className="text-[10px] font-bold text-[var(--muted)] dark:text-[#8c8c9a] mr-1">Suggestions:</span>
                {activeScope.companySize.suggestions.map((sug) => (
                  <button
                    key={sug}
                    type="button"
                    onClick={() => handleAddItem('companySize', sug)}
                    className="rounded-full border border-[#e5dfd4] dark:border-[#2a2a32] bg-[#fffdf9] dark:bg-[#1a1a20] px-2.5 py-0.5 text-[10px] font-bold text-[var(--muted)] dark:text-zinc-400 hover:border-[var(--ink)] dark:hover:border-white hover:text-[var(--ink)] dark:hover:text-white transition"
                  >
                    {sug}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* SECTION 2: COMMUNITY TARGETING & INTENT SIGNALS */}
          <div className="space-y-4">
            <div>
              <span className="status-label text-[10px] text-[var(--muted)] dark:text-[#8c8c9a]">COMMUNITY GROUP INTELLIGENCE</span>
              <h2 className="text-sm font-black text-[var(--ink)] dark:text-white mt-0.5">Decision-Makers & Intent Triggers</h2>
            </div>

            {/* Decision Makers Card */}
            <div className="rounded-xl border border-[var(--border)] dark:border-[#242429] bg-white dark:bg-[#161619] p-5 sm:p-6 shadow-2xs space-y-3">
              <div className="flex items-center gap-2">
                <Users size={15} className="text-[#327017]" />
                <h3 className="text-xs font-black text-[var(--ink)] dark:text-white">Decision-Maker Authority</h3>
              </div>
              <p className="text-xs text-[var(--muted)] dark:text-[#8c8c9a]">
                {activeScope.decisionMakers.description}
              </p>

              {/* Selected Pills */}
              <div className="flex flex-wrap items-center gap-1.5 pt-1">
                {activeScope.decisionMakers.selected.map((item) => (
                  <span
                    key={item}
                    className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border)] dark:border-[#2a2a32] bg-[#f8f4ec] dark:bg-[#202026] px-3 py-1 text-xs font-bold text-[var(--ink)] dark:text-zinc-200"
                  >
                    <span>{item}</span>
                    <button
                      type="button"
                      onClick={() => handleRemoveItem('decisionMakers', item)}
                      className="text-[var(--muted)] dark:text-[#8c8c9a] hover:text-red-600 dark:hover:text-red-400"
                    >
                      <X size={11} />
                    </button>
                  </span>
                ))}

                {showAddRole ? (
                  <div className="flex items-center gap-1">
                    <input
                      value={newRoleInput}
                      onChange={(e) => setNewRoleInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          handleAddItem('decisionMakers', newRoleInput)
                          setNewRoleInput('')
                          setShowAddRole(false)
                        }
                      }}
                      placeholder="e.g. Kitchen Managing Partner"
                      className="rounded-full border border-[var(--border)] dark:border-[#2a2a32] bg-white dark:bg-[#1a1a20] px-2.5 py-1 text-xs text-[var(--ink)] dark:text-white outline-none"
                      autoFocus
                    />
                    <button
                      type="button"
                      onClick={() => {
                        handleAddItem('decisionMakers', newRoleInput)
                        setNewRoleInput('')
                        setShowAddRole(false)
                      }}
                      className="rounded-full bg-[var(--ink)] dark:bg-white px-2.5 py-1 text-[10px] font-bold text-white dark:text-[#111114]"
                    >
                      Add
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowAddRole(false)}
                      className="text-[10px] text-[var(--muted)] dark:text-[#8c8c9a]"
                    >
                      Cancel
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setShowAddRole(true)}
                    className="inline-flex items-center gap-1 rounded-full border border-dashed border-[#dec9ab] dark:border-[#383842] px-3 py-1 text-xs font-bold text-[var(--muted)] dark:text-[#8c8c9a] hover:border-[var(--ink)] dark:hover:border-white hover:text-[var(--ink)] dark:hover:text-white"
                  >
                    <Plus size={11} /> Add role
                  </button>
                )}
              </div>

              {/* Suggestions */}
              <div className="border-t border-[#f0ebd9] dark:border-[#242429] pt-3 flex flex-wrap items-center gap-1.5">
                <span className="text-[10px] font-bold text-[var(--muted)] dark:text-[#8c8c9a] mr-1">Suggestions:</span>
                {activeScope.decisionMakers.suggestions.map((sug) => (
                  <button
                    key={sug}
                    type="button"
                    onClick={() => handleAddItem('decisionMakers', sug)}
                    className="rounded-full border border-[#e5dfd4] dark:border-[#2a2a32] bg-[#fffdf9] dark:bg-[#1a1a20] px-2.5 py-0.5 text-[10px] font-bold text-[var(--muted)] dark:text-zinc-400 hover:border-[var(--ink)] dark:hover:border-white hover:text-[var(--ink)] dark:hover:text-white transition"
                  >
                    {sug}
                  </button>
                ))}
              </div>
            </div>

            {/* Pain Triggers (What AI Listener Noticing in Group Chat) */}
            <div className="rounded-xl border border-[#f5dda6] dark:border-[#423419] bg-[#fffbf2] dark:bg-[#19150d] p-5 sm:p-6 shadow-2xs space-y-3">
              <div className="flex items-center gap-2">
                <Zap size={15} className="text-[#855400] dark:text-[#fcd34d]" />
                <h3 className="text-xs font-black text-[var(--ink)] dark:text-white">
                  Pain Triggers (What AI listens for)
                </h3>
              </div>
              <p className="text-xs text-[var(--muted)] dark:text-[#8c8c9a]">
                {activeScope.painTriggers.description}
              </p>

              {/* Selected Pills */}
              <div className="flex flex-wrap items-center gap-1.5 pt-1">
                {activeScope.painTriggers.selected.map((item) => (
                  <span
                    key={item}
                    className="inline-flex items-center gap-1.5 rounded-full border border-[#f5dda6] dark:border-[#423419] bg-[#fffdf5] dark:bg-[#251e12] px-3 py-1 text-xs font-bold text-[#6e4600] dark:text-[#fcd34d]"
                  >
                    <span>{item}</span>
                    <button
                      type="button"
                      onClick={() => handleRemoveItem('painTriggers', item)}
                      className="text-[#96630a] dark:text-[#fcd34d]/80 hover:text-red-600 dark:hover:text-red-400"
                    >
                      <X size={11} />
                    </button>
                  </span>
                ))}

                {showAddPain ? (
                  <div className="flex items-center gap-1">
                    <input
                      value={newPainInput}
                      onChange={(e) => setNewPainInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          handleAddItem('painTriggers', newPainInput)
                          setNewPainInput('')
                          setShowAddPain(false)
                        }
                      }}
                      placeholder="e.g. Riders stealing customer cash"
                      className="rounded-full border border-[#ecd291] dark:border-[#423419] bg-white dark:bg-[#1a1a20] px-2.5 py-1 text-xs text-[var(--ink)] dark:text-white outline-none"
                      autoFocus
                    />
                    <button
                      type="button"
                      onClick={() => {
                        handleAddItem('painTriggers', newPainInput)
                        setNewPainInput('')
                        setShowAddPain(false)
                      }}
                      className="rounded-full bg-[#855400] dark:bg-[#fcd34d] px-2.5 py-1 text-[10px] font-bold text-white dark:text-[#19150d]"
                    >
                      Add
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowAddPain(false)}
                      className="text-[10px] text-[var(--muted)] dark:text-[#8c8c9a]"
                    >
                      Cancel
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setShowAddPain(true)}
                    className="inline-flex items-center gap-1 rounded-full border border-dashed border-[#dec9ab] dark:border-[#423419] px-3 py-1 text-xs font-bold text-[#855400] dark:text-[#fcd34d] hover:border-[var(--ink)] dark:hover:border-white"
                  >
                    <Plus size={11} /> Add pain trigger
                  </button>
                )}
              </div>

              {/* Suggestions */}
              <div className="border-t border-[#f0ebd9] dark:border-[#302613] pt-3 flex flex-wrap items-center gap-1.5">
                <span className="text-[10px] font-bold text-[var(--muted)] dark:text-[#8c8c9a] mr-1">Suggestions:</span>
                {activeScope.painTriggers.suggestions.map((sug) => (
                  <button
                    key={sug}
                    type="button"
                    onClick={() => handleAddItem('painTriggers', sug)}
                    className="rounded-full border border-[#f5dda6] dark:border-[#423419] bg-[#fffdf5] dark:bg-[#20190e] px-2.5 py-0.5 text-[10px] font-bold text-[#855400] dark:text-[#fcd34d] hover:border-[#855400] transition"
                  >
                    {sug}
                  </button>
                ))}
              </div>
            </div>

            {/* Negative Exclusions (Noise to Ignore) */}
            <div className="rounded-xl border border-[#fbd3d3] dark:border-[#4a1c1c] bg-[#fff5f5] dark:bg-[#1c1010] p-5 sm:p-6 shadow-2xs space-y-3">
              <div className="flex items-center gap-2">
                <X size={15} className="text-[#c62828] dark:text-red-400" />
                <h3 className="text-xs font-black text-[var(--ink)] dark:text-white">
                  Negative Exclusions (Noise to Ignore)
                </h3>
              </div>
              <p className="text-xs text-[var(--muted)] dark:text-[#8c8c9a]">
                {activeScope.negativeExclusions.description}
              </p>

              {/* Selected Pills */}
              <div className="flex flex-wrap items-center gap-1.5 pt-1">
                {activeScope.negativeExclusions.selected.map((item) => (
                  <span
                    key={item}
                    className="inline-flex items-center gap-1.5 rounded-full border border-[#fbd3d3] dark:border-[#4a1c1c] bg-white dark:bg-[#261414] px-3 py-1 text-xs font-bold text-[#b71c1c] dark:text-red-400"
                  >
                    <span>{item}</span>
                    <button
                      type="button"
                      onClick={() => handleRemoveItem('negativeExclusions', item)}
                      className="text-[#b71c1c] dark:text-red-400 hover:text-black dark:hover:text-white"
                    >
                      <X size={11} />
                    </button>
                  </span>
                ))}

                {showAddExclusion ? (
                  <div className="flex items-center gap-1">
                    <input
                      value={newExclusionInput}
                      onChange={(e) => setNewExclusionInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          handleAddItem('negativeExclusions', newExclusionInput)
                          setNewExclusionInput('')
                          setShowAddExclusion(false)
                        }
                      }}
                      placeholder="e.g. Real estate marketing"
                      className="rounded-full border border-[#fbd3d3] dark:border-[#4a1c1c] bg-white dark:bg-[#1a1a20] px-2.5 py-1 text-xs text-[var(--ink)] dark:text-white outline-none"
                      autoFocus
                    />
                    <button
                      type="button"
                      onClick={() => {
                        handleAddItem('negativeExclusions', newExclusionInput)
                        setNewExclusionInput('')
                        setShowAddExclusion(false)
                      }}
                      className="rounded-full bg-[#c62828] dark:bg-red-500 px-2.5 py-1 text-[10px] font-bold text-white"
                    >
                      Add
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowAddExclusion(false)}
                      className="text-[10px] text-[var(--muted)] dark:text-[#8c8c9a]"
                    >
                      Cancel
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setShowAddExclusion(true)}
                    className="inline-flex items-center gap-1 rounded-full border border-dashed border-[#dec9ab] dark:border-[#4a1c1c] px-3 py-1 text-xs font-bold text-[#c62828] dark:text-red-400 hover:border-[var(--ink)]"
                  >
                    <Plus size={11} /> Add exclusion
                  </button>
                )}
              </div>

              {/* Suggestions */}
              <div className="border-t border-[#f0ebd9] dark:border-[#2f1818] pt-3 flex flex-wrap items-center gap-1.5">
                <span className="text-[10px] font-bold text-[var(--muted)] dark:text-[#8c8c9a] mr-1">Suggestions:</span>
                {activeScope.negativeExclusions.suggestions.map((sug) => (
                  <button
                    key={sug}
                    type="button"
                    onClick={() => handleAddItem('negativeExclusions', sug)}
                    className="rounded-full border border-[#fbd3d3] dark:border-[#4a1c1c] bg-[#fffafa] dark:bg-[#201212] px-2.5 py-0.5 text-[10px] font-bold text-[#c62828] dark:text-red-400 hover:border-[#c62828] transition"
                  >
                    {sug}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    </Shell>
  )
}

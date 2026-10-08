'use client'

import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { Check, ChevronsUpDown, Loader2, Search } from 'lucide-react'
import type { ChannelGroup } from '@/lib/schemas'

type GroupSearchSelectProps = {
  groups: ChannelGroup[]
  value?: string
  loading?: boolean
  disabled?: boolean
  onSelect: (group: ChannelGroup) => void
  memberCountLabel?: (group: ChannelGroup) => string
}

export function GroupSearchSelect({
  groups,
  value,
  loading = false,
  disabled = false,
  onSelect,
  memberCountLabel,
}: GroupSearchSelectProps) {
  const listId = useId()
  const rootRef = useRef<HTMLDivElement>(null)
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const selected = groups.find((group) => group.id === value) ?? null

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase()
    if (!needle) return groups
    return groups.filter(
      (group) =>
        group.name.toLowerCase().includes(needle) || group.id.toLowerCase().includes(needle),
    )
  }, [groups, query])

  useEffect(() => {
    if (!open) return
    function onPointerDown(event: MouseEvent) {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false)
    }
    function onKey(event: KeyboardEvent) {
      if (event.key === 'Escape') setOpen(false)
    }
    window.addEventListener('mousedown', onPointerDown)
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('mousedown', onPointerDown)
      window.removeEventListener('keydown', onKey)
    }
  }, [open])

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        disabled={disabled || loading}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listId}
        onClick={() => setOpen((current) => !current)}
        className="flex w-full items-center justify-between gap-3 rounded-2xl border border-white/10 bg-white/5 px-4 py-3 text-left transition hover:border-white/25 disabled:opacity-50"
      >
        <span className="min-w-0">
          {loading ? (
            <span className="inline-flex items-center gap-2 text-sm text-white/60">
              <Loader2 size={14} className="animate-spin" /> Loading groups…
            </span>
          ) : selected ? (
            <>
              <span className="block truncate text-sm font-bold text-white">{selected.name}</span>
              <span className="mt-0.5 block truncate text-[11px] text-white/45">
                {memberCountLabel?.(selected) ??
                  (selected.memberCount > 0
                    ? `${selected.memberCount} members`
                    : 'Member count unavailable')}
              </span>
            </>
          ) : (
            <span className="text-sm text-white/50">Search and select a group…</span>
          )}
        </span>
        <ChevronsUpDown size={16} className="shrink-0 text-white/40" />
      </button>

      {open ? (
        <div className="absolute left-0 right-0 top-[calc(100%+0.5rem)] z-30 overflow-hidden rounded-2xl border border-white/10 bg-[#141418] shadow-[0_24px_80px_rgba(0,0,0,0.45)]">
          <div className="flex items-center gap-2 border-b border-white/10 px-3 py-2.5">
            <Search size={14} className="text-white/35" />
            <input
              autoFocus
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search groups…"
              className="w-full bg-transparent text-sm text-white outline-none placeholder:text-white/35"
            />
          </div>
          <ul id={listId} role="listbox" className="max-h-64 overflow-y-auto py-1">
            {filtered.length === 0 ? (
              <li className="px-4 py-6 text-center text-xs text-white/45">No groups match that search.</li>
            ) : (
              filtered.map((group) => {
                const active = group.id === value
                return (
                  <li key={group.id} role="option" aria-selected={active}>
                    <button
                      type="button"
                      onClick={() => {
                        onSelect(group)
                        setOpen(false)
                        setQuery('')
                      }}
                      className={`flex w-full items-start justify-between gap-3 px-4 py-2.5 text-left transition ${
                        active ? 'bg-[#ffc93c]/12' : 'hover:bg-white/5'
                      }`}
                    >
                      <span className="min-w-0">
                        <span className="block truncate text-sm font-semibold text-white">
                          {group.name}
                        </span>
                        <span className="mt-0.5 block truncate text-[11px] text-white/40">
                          {memberCountLabel?.(group) ??
                            (group.memberCount > 0
                              ? `${group.memberCount} members`
                              : 'Member count unavailable')}
                        </span>
                      </span>
                      {active ? <Check size={14} className="mt-0.5 shrink-0 text-[#ffc93c]" /> : null}
                    </button>
                  </li>
                )
              })
            )}
          </ul>
        </div>
      ) : null}
    </div>
  )
}

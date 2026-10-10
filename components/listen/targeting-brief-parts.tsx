'use client'

import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { Plus, X, type LucideIcon } from 'lucide-react'
import { classNames } from '@/components/signalroom/ui'
import { uniqueStrings, type SectionMode } from '@/lib/listeners/targeting-brief'

const MUTED = 'text-[var(--muted)] dark:text-[#8c8c9a]'

/** Boolean flag that resets itself after `ms`; the pending timer is cleared on unmount. */
export function useTransientFlag(ms: number): readonly [boolean, () => void] {
  const [active, setActive] = useState(false)
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)

  useEffect(() => () => clearTimeout(timer.current), [])

  const trigger = useCallback(() => {
    clearTimeout(timer.current)
    setActive(true)
    timer.current = setTimeout(() => setActive(false), ms)
  }, [ms])

  return [active, trigger] as const
}

/** Returns the URL only when it is a safe http(s) link, otherwise `undefined`. */
export function toSafeHttpUrl(value: string): string | undefined {
  try {
    const url = new URL(value.trim())
    return url.protocol === 'http:' || url.protocol === 'https:' ? url.toString() : undefined
  } catch {
    return undefined
  }
}

export function SectionNote({ children, italic = false }: { children: ReactNode; italic?: boolean }) {
  return <p className={classNames('pt-0.5 text-[10px]', MUTED, italic && 'italic')}>{children}</p>
}

export function SectionShell({
  title,
  icon: Icon,
  iconClassName,
  mode,
  onModeChange,
  children,
}: {
  title: string
  icon: LucideIcon
  iconClassName: string
  mode: SectionMode
  onModeChange: (mode: SectionMode) => void
  children: ReactNode
}) {
  const isCustom = mode === 'custom'
  return (
    <section className="space-y-2 rounded-xl border border-[var(--border)] bg-white p-3.5 shadow-2xs dark:border-[#26262b] dark:bg-[#161619]">
      <div className="flex items-center justify-between gap-2 border-b border-[#f3eee4] pb-2 dark:border-[#242429]">
        <div className="flex min-w-0 items-center gap-1.5">
          <Icon size={13} className={classNames('shrink-0', iconClassName)} />
          <h4 className="truncate text-xs font-black text-[var(--ink)] dark:text-white">{title}</h4>
          <span
            className={classNames(
              'shrink-0 rounded-full px-1.5 py-0.5 text-[9px] font-bold',
              isCustom
                ? 'bg-[#ffebd9] text-[#c2410c] dark:bg-[#331c10] dark:text-[#fb923c]'
                : 'bg-[#f0ebd9] dark:bg-[#242429]',
              !isCustom && MUTED,
            )}
          >
            {isCustom ? 'Custom Active' : 'Project Default'}
          </span>
        </div>

        <div
          role="group"
          aria-label={`${title} source`}
          className="flex shrink-0 items-center rounded-lg bg-[#efe9dd] p-0.5 text-[10px] font-bold dark:bg-[#202028]"
        >
          <button
            type="button"
            aria-pressed={!isCustom}
            onClick={() => onModeChange('project')}
            className={classNames(
              'rounded-md px-2 py-0.5 transition',
              !isCustom
                ? 'bg-white font-extrabold text-[var(--ink)] shadow-2xs dark:bg-[#2c2c36] dark:text-white'
                : `${MUTED} hover:text-[var(--ink)] dark:hover:text-white`,
            )}
          >
            🏢 Project
          </button>
          <button
            type="button"
            aria-pressed={isCustom}
            onClick={() => onModeChange('custom')}
            className={classNames(
              'rounded-md px-2 py-0.5 transition',
              isCustom
                ? 'bg-[var(--ink)] font-extrabold text-white shadow-2xs dark:bg-white dark:text-[#0c0c0e]'
                : `${MUTED} hover:text-[var(--ink)] dark:hover:text-white`,
            )}
          >
            🎯 Custom
          </button>
        </div>
      </div>
      {children}
    </section>
  )
}

/** Read-only value (project mode) or textarea (custom mode) for free-text sections. */
export function TextSectionBody({
  mode,
  projectValue,
  value,
  onChange,
  rows,
  label,
  customHint,
  projectHint,
}: {
  mode: SectionMode
  projectValue: string
  value: string
  onChange: (value: string) => void
  rows: number
  label: string
  customHint: ReactNode
  projectHint: ReactNode
}) {
  if (mode === 'custom') {
    return (
      <div className="space-y-1 pt-1">
        <textarea
          aria-label={label}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          rows={rows}
          className="w-full resize-none rounded-xl border border-[#f5dda6] bg-[#fffdfa] p-3 text-xs leading-relaxed text-[#3d372f] outline-none focus:border-[var(--ink)] dark:border-[#4a3915] dark:bg-[#1c1710] dark:text-zinc-200 dark:focus:border-zinc-400"
        />
        <SectionNote>{customHint}</SectionNote>
      </div>
    )
  }
  return (
    <div className="space-y-1 pt-1">
      <div className="rounded-xl border border-[var(--border)] bg-[#fbf9f4] p-3 text-xs leading-relaxed text-[#524b42] dark:border-[#26262b] dark:bg-[#121215] dark:text-zinc-300">
        {projectValue || <span className={classNames('italic', MUTED)}>Not set in project defaults</span>}
      </div>
      <SectionNote italic>{projectHint}</SectionNote>
    </div>
  )
}

export type ChipTone = 'orange' | 'sky' | 'violet' | 'amber' | 'rose'

const CHIP_CUSTOM_TONE: Record<ChipTone, string> = {
  orange:
    'border border-[#f0cfa0] bg-[#fffdfa] text-[var(--ink)] dark:border-[#523d24] dark:bg-[#221c12] dark:text-zinc-200',
  sky: 'border border-[#b3e5fc] bg-[#f0f8fd] text-[var(--ink)] dark:border-[#164e63] dark:bg-[#0c2430] dark:text-zinc-200',
  violet:
    'border border-[#d8c5f8] bg-[#fdfcff] text-[var(--ink)] dark:border-[#4a2e7c] dark:bg-[#1c152a] dark:text-zinc-200',
  amber:
    'border border-[#fde68a] bg-[#fffbeb] text-[var(--ink)] dark:border-[#534015] dark:bg-[#261f0e] dark:text-zinc-200',
  rose: 'border border-[#fecdd3] bg-[#fff1f2] text-[#9f1239] dark:border-[#521b25] dark:bg-[#281014] dark:text-[#fda4af]',
}

const CHIP_PROJECT_TONE =
  'border border-[var(--border)] bg-[#f8f4ec] text-[#4a453e] dark:border-[#26262b] dark:bg-[#18181c] dark:text-zinc-400'

const ADD_BUTTON_CLASS =
  'inline-flex items-center gap-1 rounded-full border border-dashed border-[#dec9ab] px-2.5 py-1 text-xs font-bold text-[var(--muted)] hover:border-[var(--ink)] hover:text-[var(--ink)] dark:border-[#4a3915] dark:text-[#8c8c9a] dark:hover:border-zinc-400 dark:hover:text-white'

const CONFIRM_BUTTON_CLASS =
  'rounded-full bg-[var(--ink)] px-2.5 py-1 text-[10px] font-bold text-white dark:bg-white dark:text-[#0c0c0e]'

const CANCEL_BUTTON_CLASS = `px-1 text-[10px] ${MUTED} hover:text-[var(--ink)] dark:hover:text-white`

const REMOVE_BUTTON_CLASS = 'ml-0.5 text-[var(--muted)] hover:text-red-600 dark:text-[#8c8c9a]'

/** Chip list; read-only when `editable` is false, otherwise supports add/remove. */
export function ChipEditor({
  values,
  editable,
  onChange,
  tone,
  placeholder,
  addLabel,
  emptyLabel = 'None set',
}: {
  values: string[]
  editable: boolean
  onChange: (values: string[]) => void
  tone: ChipTone
  placeholder: string
  addLabel: string
  emptyLabel?: string
}) {
  const [adding, setAdding] = useState(false)
  const [draft, setDraft] = useState('')
  // Scopes can carry near-duplicate chips (whitespace / NFC) — normalize + index keys.
  const uniqueValues = uniqueStrings(values)

  const closeAdd = () => {
    setDraft('')
    setAdding(false)
  }

  const commit = () => {
    const next = draft.trim()
    if (!next) return
    onChange(uniqueStrings([...uniqueValues, next]))
    closeAdd()
  }

  return (
    <div className="flex flex-wrap items-center gap-1.5 pt-1">
      {uniqueValues.length === 0 && !editable ? (
        <span className={classNames('text-xs italic', MUTED)}>{emptyLabel}</span>
      ) : null}

      {uniqueValues.map((value, index) => (
        <span
          key={`chip-${index}`}
          className={classNames(
            'inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-bold shadow-2xs transition',
            editable ? CHIP_CUSTOM_TONE[tone] : CHIP_PROJECT_TONE,
          )}
        >
          <span>{value}</span>
          {editable ? (
            <button
              type="button"
              aria-label={`Remove ${value}`}
              onClick={() => onChange(uniqueValues.filter((item) => item !== value))}
              className={REMOVE_BUTTON_CLASS}
            >
              <X size={10} />
            </button>
          ) : null}
        </span>
      ))}

      {editable ? (
        adding ? (
          <div className="flex items-center gap-1">
            <input
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter') {
                  event.preventDefault()
                  commit()
                } else if (event.key === 'Escape') {
                  closeAdd()
                }
              }}
              placeholder={placeholder}
              aria-label={addLabel}
              className="rounded-full border border-[var(--border)] bg-white px-2.5 py-1 text-xs text-[var(--ink)] outline-none dark:border-[#2a2a30] dark:bg-[#18181c] dark:text-white"
              autoFocus
            />
            <button type="button" onClick={commit} className={CONFIRM_BUTTON_CLASS}>
              Add
            </button>
            <button type="button" onClick={closeAdd} className={CANCEL_BUTTON_CLASS}>
              Cancel
            </button>
          </div>
        ) : (
          <button type="button" onClick={() => setAdding(true)} className={ADD_BUTTON_CLASS}>
            <Plus size={10} /> Add
          </button>
        )
      ) : null}
    </div>
  )
}

/** Checklist of positive criteria with add/remove when editable. */
export function CriteriaEditor({
  values,
  editable,
  onChange,
}: {
  values: string[]
  editable: boolean
  onChange: (values: string[]) => void
}) {
  const [adding, setAdding] = useState(false)
  const [draft, setDraft] = useState('')

  const closeAdd = () => {
    setDraft('')
    setAdding(false)
  }

  const commit = () => {
    const next = draft.trim()
    if (!next) return
    onChange(uniqueStrings([...values, next]))
    closeAdd()
  }

  const uniqueValues = uniqueStrings(values)

  return (
    <div className="space-y-1.5 pt-1">
      {uniqueValues.length === 0 && !editable ? (
        <span className={classNames('text-xs italic', MUTED)}>None set</span>
      ) : null}

      {uniqueValues.map((criterion, index) => (
        <div
          key={`criterion-${index}`}
          className="flex items-start justify-between gap-2 rounded-xl border border-[var(--border)] bg-[#fffdf9] p-3 text-xs text-[#3b362f] shadow-2xs dark:border-[#26262b] dark:bg-[#131316] dark:text-zinc-200"
        >
          <div className="flex items-start gap-2">
            <span className="font-black text-[#3e8a1d] dark:text-[#4ade80]">✓</span>
            <p className="leading-snug">{criterion}</p>
          </div>
          {editable ? (
            <button
              type="button"
              aria-label={`Remove criterion: ${criterion}`}
              onClick={() => onChange(uniqueValues.filter((item) => item !== criterion))}
              className="shrink-0 text-[var(--muted)] hover:text-red-600 dark:text-[#8c8c9a]"
            >
              <X size={11} />
            </button>
          ) : null}
        </div>
      ))}

      {editable ? (
        adding ? (
          <div className="space-y-1.5 rounded-xl border border-[var(--border)] bg-white p-3 dark:border-[#2a2a30] dark:bg-[#161619]">
            <textarea
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              placeholder="e.g. Must manage at least 5 dispatch riders..."
              aria-label="New positive criterion"
              rows={2}
              className="w-full resize-none bg-transparent text-xs text-[var(--ink)] outline-none placeholder:text-[var(--muted)] dark:text-white dark:placeholder:text-[#767682]"
              autoFocus
            />
            <div className="flex justify-end gap-1.5">
              <button type="button" onClick={closeAdd} className={CANCEL_BUTTON_CLASS}>
                Cancel
              </button>
              <button
                type="button"
                onClick={commit}
                className="rounded-full bg-[var(--ink)] px-3 py-1 text-[10px] font-bold text-white dark:bg-white dark:text-[#0c0c0e]"
              >
                Save
              </button>
            </div>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => setAdding(true)}
            className="flex w-full items-center justify-center gap-1 rounded-xl border border-dashed border-[#dec9ab] py-2.5 text-xs font-bold text-[var(--muted)] hover:border-[var(--ink)] hover:text-[var(--ink)] dark:border-[#4a3915] dark:text-[#8c8c9a] dark:hover:border-zinc-400 dark:hover:text-white"
          >
            <Plus size={11} /> Add positive criteria
          </button>
        )
      ) : null}
    </div>
  )
}

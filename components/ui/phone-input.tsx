'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { ChevronDown, Search } from 'lucide-react'
import {
  PHONE_COUNTRIES,
  defaultPhoneCountry,
  filterPhoneCountries,
  findPhoneCountry,
  toE164,
  type PhoneCountry,
} from '@/lib/phone/countries'
import { classNames } from '@/components/signalroom/ui'

export function PhoneInput({
  value,
  onChange,
  disabled,
  className,
  inputClassName,
}: {
  /** Full E.164 when valid, otherwise best-effort composition. */
  value: string
  onChange: (e164: string, meta: { country: PhoneCountry; national: string; valid: boolean }) => void
  disabled?: boolean
  className?: string
  inputClassName?: string
}) {
  const initial = useMemo(() => splitE164(value), [])
  const [countryIso, setCountryIso] = useState(initial.country.iso)
  const [national, setNational] = useState(initial.national)
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const rootRef = useRef<HTMLDivElement>(null)
  const searchRef = useRef<HTMLInputElement>(null)

  const country = findPhoneCountry(countryIso) ?? defaultPhoneCountry()
  const filtered = useMemo(() => filterPhoneCountries(query), [query])

  useEffect(() => {
    if (!open) return
    const onPointer = (event: MouseEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) {
        setOpen(false)
        setQuery('')
      }
    }
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false)
        setQuery('')
      }
    }
    window.addEventListener('mousedown', onPointer)
    window.addEventListener('keydown', onKey)
    const focusId = window.setTimeout(() => searchRef.current?.focus(), 0)
    return () => {
      window.clearTimeout(focusId)
      window.removeEventListener('mousedown', onPointer)
      window.removeEventListener('keydown', onKey)
    }
  }, [open])

  function emit(nextCountry: PhoneCountry, nextNational: string) {
    const e164 = toE164(nextCountry, nextNational)
    onChange(e164 ?? `+${nextCountry.dial}${nextNational.replace(/\D/g, '')}`, {
      country: nextCountry,
      national: nextNational,
      valid: Boolean(e164),
    })
  }

  return (
    <div ref={rootRef} className={classNames('relative z-30', className)}>
      <div
        className={classNames(
          'flex overflow-hidden rounded-2xl border border-white/10 bg-white/5',
          inputClassName,
        )}
      >
        <button
          type="button"
          disabled={disabled}
          aria-haspopup="listbox"
          aria-expanded={open}
          onClick={() => {
            setOpen((value) => !value)
            setQuery('')
          }}
          className="inline-flex shrink-0 items-center gap-1.5 border-r border-white/10 px-3 py-3 text-sm hover:bg-white/5 disabled:opacity-50"
        >
          <span aria-hidden>{country.flag}</span>
          <span className="font-mono text-xs text-white/70">+{country.dial}</span>
          <ChevronDown
            size={14}
            className={classNames('text-white/40 transition', open ? 'rotate-180' : '')}
          />
        </button>
        <input
          type="tel"
          inputMode="numeric"
          autoComplete="tel-national"
          disabled={disabled}
          value={national}
          onChange={(event) => {
            const next = event.target.value
            setNational(next)
            emit(country, next)
          }}
          placeholder="80X XXX XXXX"
          className="min-w-0 flex-1 bg-transparent px-4 py-3 text-sm outline-none placeholder:text-white/30"
        />
      </div>

      {open ? (
        <div className="absolute left-0 right-0 z-40 mt-2 overflow-hidden rounded-2xl border border-white/10 bg-[#121216] shadow-[0_24px_60px_rgba(0,0,0,0.55)]">
          <div className="flex items-center gap-2 border-b border-white/8 px-3 py-2.5">
            <Search size={14} className="shrink-0 text-white/35" />
            <input
              ref={searchRef}
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search country or code"
              className="w-full bg-transparent text-sm outline-none placeholder:text-white/30"
            />
          </div>
          <ul
            role="listbox"
            className="custom-scrollbar max-h-64 overflow-y-auto overscroll-contain py-1 [scrollbar-gutter:stable] [scrollbar-width:thin] [scrollbar-color:rgba(140,140,150,0.35)_transparent]"
          >
            {filtered.length === 0 ? (
              <li className="px-3 py-4 text-center text-[12px] text-white/40">No countries match.</li>
            ) : (
              filtered.map((row) => (
                <li key={row.iso}>
                  <button
                    type="button"
                    role="option"
                    aria-selected={row.iso === country.iso}
                    className={classNames(
                      'flex w-full items-center gap-2.5 px-3 py-2 text-left text-sm transition hover:bg-white/[0.06]',
                      row.iso === country.iso ? 'bg-white/[0.08]' : '',
                    )}
                    onClick={() => {
                      setCountryIso(row.iso)
                      setOpen(false)
                      setQuery('')
                      emit(row, national)
                    }}
                  >
                    <span aria-hidden className="w-6 text-center text-base leading-none">
                      {row.flag}
                    </span>
                    <span className="min-w-0 flex-1 truncate text-white/90">{row.name}</span>
                    <span className="shrink-0 font-mono text-[11px] text-white/40">+{row.dial}</span>
                  </button>
                </li>
              ))
            )}
          </ul>
        </div>
      ) : null}
    </div>
  )
}

function splitE164(value: string): { country: PhoneCountry; national: string } {
  const digits = value.replace(/\D/g, '')
  const sorted = [...PHONE_COUNTRIES].sort((a, b) => b.dial.length - a.dial.length)
  for (const row of sorted) {
    if (digits.startsWith(row.dial)) {
      return { country: row, national: digits.slice(row.dial.length) }
    }
  }
  return { country: defaultPhoneCountry(), national: digits }
}

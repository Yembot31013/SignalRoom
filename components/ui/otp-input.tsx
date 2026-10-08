'use client'

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ClipboardEvent,
  type KeyboardEvent,
} from 'react'
import { ClipboardPaste } from 'lucide-react'
import { classNames } from '@/components/signalroom/ui'

function digitsOnly(value: string, max: number): string {
  return value.replace(/\D/g, '').slice(0, max)
}

export function OtpInput({
  value,
  onChange,
  length = 5,
  disabled,
  autoFocus,
  onComplete,
  className,
}: {
  value: string
  onChange: (next: string) => void
  length?: number
  disabled?: boolean
  autoFocus?: boolean
  onComplete?: (code: string) => void
  className?: string
}) {
  const inputsRef = useRef<Array<HTMLInputElement | null>>([])
  const [pasteHint, setPasteHint] = useState<string | null>(null)
  const cells = Array.from({ length }, (_, index) => value[index] ?? '')

  useEffect(() => {
    if (!autoFocus || disabled) return
    const id = window.setTimeout(() => inputsRef.current[0]?.focus(), 0)
    return () => window.clearTimeout(id)
  }, [autoFocus, disabled])

  const applyCode = useCallback(
    (raw: string, startIndex = 0) => {
      const incoming = digitsOnly(raw, length - startIndex)
      if (!incoming) return
      const chars = Array.from({ length }, (_, index) => value[index] ?? '')
      for (let i = 0; i < incoming.length; i++) {
        chars[startIndex + i] = incoming[i]!
      }
      const next = chars.join('').slice(0, length)
      onChange(next)
      const focusAt = Math.min(startIndex + incoming.length, length - 1)
      inputsRef.current[focusAt]?.focus()
      if (next.length === length) onComplete?.(next)
    },
    [length, onChange, onComplete, value],
  )

  async function pasteFromClipboard() {
    setPasteHint(null)
    try {
      if (!navigator.clipboard?.readText) {
        setPasteHint('Clipboard paste isn’t available here — use Ctrl/⌘+V in a box.')
        return
      }
      const text = await navigator.clipboard.readText()
      const code = digitsOnly(text, length)
      if (!code) {
        setPasteHint('Clipboard doesn’t have a numeric code.')
        return
      }
      onChange(code)
      inputsRef.current[Math.min(code.length, length) - 1]?.focus()
      if (code.length === length) onComplete?.(code)
    } catch {
      setPasteHint('Couldn’t read clipboard — paste with Ctrl/⌘+V instead.')
    }
  }

  function onKeyDown(index: number, event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'Backspace') {
      event.preventDefault()
      const chars = Array.from({ length }, (_, i) => value[i] ?? '')
      if (chars[index]) {
        chars[index] = ''
        onChange(chars.join(''))
        return
      }
      if (index > 0) {
        chars[index - 1] = ''
        onChange(chars.join(''))
        inputsRef.current[index - 1]?.focus()
      }
      return
    }
    if (event.key === 'ArrowLeft' && index > 0) {
      event.preventDefault()
      inputsRef.current[index - 1]?.focus()
    }
    if (event.key === 'ArrowRight' && index < length - 1) {
      event.preventDefault()
      inputsRef.current[index + 1]?.focus()
    }
  }

  function onPaste(event: ClipboardEvent<HTMLInputElement>, index: number) {
    event.preventDefault()
    applyCode(event.clipboardData.getData('text'), index)
  }

  return (
    <div className={classNames('w-fit max-w-full space-y-2.5', className)}>
      <div className="flex items-center justify-between gap-3">
        <p className="text-[10px] font-bold uppercase tracking-wide text-white/40">Login code</p>
        <button
          type="button"
          disabled={disabled}
          onClick={() => void pasteFromClipboard()}
          className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/5 px-2.5 py-1 text-[11px] font-semibold text-white/70 transition hover:border-white/25 hover:text-white disabled:opacity-50"
        >
          <ClipboardPaste size={12} />
          Paste
        </button>
      </div>

      <div className="flex gap-2">
        {cells.map((digit, index) => (
          <input
            // eslint-disable-next-line react/no-array-index-key -- fixed OTP slots
            key={index}
            ref={(node) => {
              inputsRef.current[index] = node
            }}
            type="text"
            inputMode="numeric"
            autoComplete={index === 0 ? 'one-time-code' : 'off'}
            name={index === 0 ? 'one-time-code' : undefined}
            maxLength={1}
            disabled={disabled}
            value={digit}
            aria-label={`Digit ${index + 1} of ${length}`}
            onChange={(event) => {
              const next = digitsOnly(event.target.value, 1)
              if (!next) {
                const chars = Array.from({ length }, (_, i) => value[i] ?? '')
                chars[index] = ''
                onChange(chars.join(''))
                return
              }
              applyCode(next, index)
            }}
            onKeyDown={(event) => onKeyDown(index, event)}
            onPaste={(event) => onPaste(event, index)}
            onFocus={(event) => event.currentTarget.select()}
            className={classNames(
              'size-11 shrink-0 rounded-xl border bg-white/5 text-center font-mono text-lg font-bold text-white outline-none transition sm:size-12',
              'focus:border-[#ffc93c] focus:bg-[#ffc93c]/10 focus:shadow-[0_0_0_3px_rgba(255,201,60,0.15)]',
              digit ? 'border-[#ffc93c]/45' : 'border-white/10',
              disabled ? 'opacity-50' : '',
            )}
          />
        ))}
      </div>

      {pasteHint ? <p className="text-[11px] text-white/45">{pasteHint}</p> : null}
    </div>
  )
}

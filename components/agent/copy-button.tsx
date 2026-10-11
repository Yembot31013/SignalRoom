'use client'

import { useEffect, useRef, useState } from 'react'
import { Check, Copy } from 'lucide-react'
import { classNames } from '@/components/signalroom/ui'

export function CopyButton({
  value,
  label = 'Copy',
  className,
}: {
  value: string
  label?: string
  className?: string
}) {
  const [copied, setCopied] = useState(false)
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)

  useEffect(() => () => clearTimeout(timer.current), [])

  async function onCopy() {
    const text = value.trim()
    if (!text) return
    try {
      await navigator.clipboard.writeText(text)
      setCopied(true)
      clearTimeout(timer.current)
      timer.current = setTimeout(() => setCopied(false), 1600)
    } catch {
      // ignore — clipboard may be blocked
    }
  }

  return (
    <button
      type="button"
      onClick={() => void onCopy()}
      aria-label={copied ? 'Copied' : label}
      title={copied ? 'Copied' : label}
      className={classNames(
        'inline-flex items-center gap-1 rounded-lg px-1.5 py-1 text-[10px] font-bold transition',
        copied
          ? 'bg-[#e8f5df] text-[#356e18] dark:bg-[#1a2e18] dark:text-[#86efac]'
          : 'bg-black/5 text-[var(--muted)] hover:bg-black/10 hover:text-[var(--ink)] dark:bg-white/5 dark:hover:bg-white/10 dark:hover:text-white',
        className,
      )}
    >
      {copied ? <Check size={12} strokeWidth={2.5} /> : <Copy size={12} />}
      <span>{copied ? 'Copied' : label}</span>
    </button>
  )
}

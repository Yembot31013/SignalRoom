'use client'

import { FileText } from 'lucide-react'
import { classNames } from '@/components/signalroom/ui'

export function ChatArtifactChip({
  name,
  id,
  tone = 'assistant',
}: {
  name: string
  id: string
  tone?: 'user' | 'assistant'
}) {
  const label = name.trim() || id
  return (
    <span
      className={classNames(
        'inline-flex max-w-full items-center gap-1.5 rounded-full px-2.5 py-1 text-[10px] font-bold',
        tone === 'user'
          ? 'bg-white/15 text-inherit'
          : 'border border-[var(--border)] bg-[#faf6ee] text-[var(--ink)] dark:border-[#2a2a30] dark:bg-[#242428] dark:text-[#f0f0f2]',
      )}
      title={id}
    >
      <FileText size={12} className="shrink-0 opacity-80" aria-hidden />
      <span className="truncate">{label}</span>
    </span>
  )
}

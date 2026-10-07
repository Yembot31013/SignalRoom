'use client'

import { useState } from 'react'
import { classNames } from '@/components/signalroom/ui'

export function ProfileAvatar({
  name,
  avatarUrl,
  size = 'md',
  className,
}: {
  name: string
  avatarUrl?: string | null
  size?: 'sm' | 'md' | 'lg'
  className?: string
}) {
  const [failed, setFailed] = useState(false)
  const initials = initialsFrom(name)
  const dim =
    size === 'sm' ? 'size-7 text-[10px]' : size === 'lg' ? 'size-11 text-sm' : 'size-9 text-[11px]'

  const safeUrl =
    avatarUrl && (avatarUrl.startsWith('https://') || avatarUrl.startsWith('http://'))
      ? avatarUrl
      : null

  if (safeUrl && !failed) {
    return (
      // eslint-disable-next-line @next/next/no-img-element -- WhatsApp CDN URLs are short-lived / dynamic
      <img
        src={safeUrl}
        alt=""
        className={classNames(
          'shrink-0 rounded-full object-cover ring-1 ring-black/5 dark:ring-white/10',
          dim,
          className,
        )}
        onError={() => setFailed(true)}
        referrerPolicy="no-referrer"
      />
    )
  }

  return (
    <span
      aria-hidden
      className={classNames(
        'inline-flex shrink-0 items-center justify-center rounded-full bg-[#fff3d6] font-black text-[var(--ink)] ring-1 ring-black/5 dark:bg-[#2a2418] dark:text-[#fcd34d] dark:ring-white/10',
        dim,
        className,
      )}
    >
      {initials}
    </span>
  )
}

function initialsFrom(name: string): string {
  const cleaned = name.replace(/@.*/g, '').trim()
  if (!cleaned) return '?'
  const parts = cleaned.split(/\s+/).filter(Boolean)
  if (parts.length >= 2) {
    return `${parts[0]![0] ?? ''}${parts[1]![0] ?? ''}`.toUpperCase()
  }
  if (/^\d+$/.test(cleaned)) return cleaned.slice(-2)
  return cleaned.slice(0, 2).toUpperCase()
}

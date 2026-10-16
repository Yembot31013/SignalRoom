'use client'

import { AlertCircle, Crosshair } from 'lucide-react'
import { classNames } from '@/components/signalroom/ui'

/** In-thread (scrollable) wide badge for outbound send failures — not sticky. */
export function ThreadSendFailureNotice({
  message,
  retryable,
  actionHint,
  needsPeerWarm,
  warmAvailable,
  warmBusy,
  onWarm,
}: {
  message: string
  retryable: boolean
  actionHint: string
  needsPeerWarm?: boolean
  warmAvailable?: boolean
  warmBusy?: boolean
  onWarm?: () => void
}) {
  return (
    <div className="flex justify-center px-1 py-1.5">
      <div
        className={classNames(
          'w-full max-w-[min(36rem,100%)] rounded-xl border px-3.5 py-2.5 text-left shadow-2xs',
          'border-red-200 bg-[#fff5f5] dark:border-red-900/60 dark:bg-[#2a1212]',
        )}
        role="status"
      >
        <div className="flex gap-2">
          <AlertCircle
            size={14}
            className="mt-0.5 shrink-0 text-red-600 dark:text-red-400"
            aria-hidden
          />
          <div className="min-w-0 flex-1">
            <p className="text-[11px] font-black text-red-800 dark:text-red-200">
              Send failed — nothing delivered
            </p>
            <p className="mt-0.5 text-[11px] leading-relaxed text-red-700/95 dark:text-red-200/90">
              {message}
            </p>
            <p className="mt-1 text-[10px] font-bold text-red-800/85 dark:text-red-300/90">
              {actionHint}
            </p>
            {retryable && needsPeerWarm && warmAvailable && onWarm ? (
              <div className="mt-2">
                <button
                  type="button"
                  disabled={warmBusy}
                  onClick={onWarm}
                  className="inline-flex items-center gap-1.5 rounded-full border border-red-300 bg-white px-3 py-1 text-[10px] font-black text-red-800 disabled:opacity-40 dark:border-red-800 dark:bg-[#1a0f0f] dark:text-red-200"
                >
                  <Crosshair size={11} className={warmBusy ? 'animate-pulse' : undefined} />
                  {warmBusy ? 'Preparing contact…' : 'Prepare contact'}
                </button>
              </div>
            ) : null}
          </div>
        </div>
      </div>
    </div>
  )
}

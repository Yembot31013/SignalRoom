'use client'

import { Suspense } from 'react'
import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import { Inbox, SendHorizontal } from 'lucide-react'
import useSWR from 'swr'
import { Shell } from '@/components/signalroom/shell'
import { classNames, type InboxFilterTab } from '@/components/signalroom/ui'

type LeadRow = {
  id: string
  name: string
  company?: string
  status?: string
  channel?: string
  lastMessage?: string
  timestamp?: string
}

type InboxPayload = {
  leads: LeadRow[]
}

async function fetchInbox(url: string): Promise<InboxPayload> {
  const response = await fetch(url)
  const payload: unknown = await response.json()
  if (typeof payload !== 'object' || payload === null || !('data' in payload) || !payload.data) {
    return { leads: [] }
  }
  const data = payload.data as { leads?: LeadRow[] }
  return { leads: data.leads ?? [] }
}

function InboxContent() {
  const searchParams = useSearchParams()
  const tabParam = searchParams.get('tab')
  const tab: InboxFilterTab =
    tabParam === 'sent' ? 'sent' : tabParam === 'got-reply' ? 'got-reply' : 'needs-reply'
  const { data, isLoading } = useSWR('/api/workspace', fetchInbox)
  const leads = data?.leads ?? []

  return (
    <div className="flex h-full flex-col">
      <header className="border-b border-[var(--border)] px-6 py-4 dark:border-[#222226]">
        <p className="status-label text-[10px] text-[var(--muted)]">Mailbox</p>
        <h1 className="mt-1 text-xl font-black tracking-tight">
          {tab === 'sent' ? 'Sent' : tab === 'got-reply' ? 'Got reply' : 'Inbox'}
        </h1>
        <div className="mt-3 flex gap-2">
          {(
            [
              ['needs-reply', 'Needs reply', '/inbox'],
              ['got-reply', 'Got reply', '/inbox?tab=got-reply'],
              ['sent', 'Sent', '/inbox?tab=sent'],
            ] as const
          ).map(([id, label, href]) => (
            <Link
              key={id}
              href={href}
              className={classNames(
                'rounded-full px-3 py-1 text-[11px] font-bold transition',
                tab === id
                  ? 'bg-[var(--yellow)] text-[var(--ink)]'
                  : 'bg-white text-[var(--muted)] dark:bg-[#161619]',
              )}
            >
              {label}
            </Link>
          ))}
        </div>
      </header>

      <div className="flex-1 overflow-y-auto px-6 py-6">
        {isLoading ? (
          <p className="text-xs text-[var(--muted)]">Loading conversations…</p>
        ) : leads.length === 0 ? (
          <div className="mx-auto max-w-md rounded-2xl border border-dashed border-[var(--border)] px-6 py-12 text-center">
            <div className="mx-auto flex size-10 items-center justify-center rounded-full bg-[#fff3d6] dark:bg-[#242428]">
              {tab === 'sent' ? <SendHorizontal size={16} /> : <Inbox size={16} />}
            </div>
            <p className="mt-3 text-sm font-black">No conversations yet</p>
            <p className="mt-1 text-xs text-[var(--muted)]">
              Leads appear here after a listener surfaces someone worth a 1:1 message.
            </p>
            <Link
              href="/listen/new"
              className="mt-4 inline-block text-xs font-bold underline-offset-2 hover:underline"
            >
              Set up a listener
            </Link>
          </div>
        ) : (
          <ul className="mx-auto max-w-2xl divide-y divide-[var(--border)] rounded-2xl border border-[var(--border)] bg-white dark:divide-[#222226] dark:border-[#222226] dark:bg-[#161619]">
            {leads.map((lead) => (
              <li key={lead.id} className="px-4 py-3">
                <p className="text-xs font-black">{lead.name}</p>
                <p className="mt-0.5 text-[11px] text-[var(--muted)]">
                  {[lead.company, lead.status, lead.channel].filter(Boolean).join(' · ')}
                </p>
                {lead.lastMessage ? (
                  <p className="mt-1 line-clamp-2 text-[11px] text-[var(--ink)]/80 dark:text-zinc-300">
                    {lead.lastMessage}
                  </p>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  )
}

export default function InboxPage() {
  return (
    <Shell>
      <Suspense fallback={<div className="p-6 text-xs text-[var(--muted)]">Loading inbox…</div>}>
        <InboxContent />
      </Suspense>
    </Shell>
  )
}

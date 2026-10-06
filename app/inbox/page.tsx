'use client'

import { Suspense, useMemo, useState } from 'react'
import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import { Inbox, SendHorizontal } from 'lucide-react'
import useSWR from 'swr'
import { Shell } from '@/components/signalroom/shell'
import { classNames, type InboxFilterTab } from '@/components/signalroom/ui'
import { ThreadBubble } from '@/components/inbox/thread-bubble'
import { readApiEnvelope } from '@/lib/http/envelope'

type LeadRow = {
  id: string
  name: string
  company?: string
  status?: string
  channel?: string
  inboxStatus?: InboxFilterTab
  lastMessage?: string
  preview?: string
  timestamp?: string
  messages?: Array<{
    id: string
    sender: string
    text: string
    time: string
    status?: string
    deletedAt?: string
  }>
}

type InboxPayload = {
  leads: LeadRow[]
}

async function fetchInbox(url: string): Promise<InboxPayload> {
  const response = await fetch(url)
  const envelope = readApiEnvelope(await response.json())
  if (!envelope?.success || !envelope.data || typeof envelope.data !== 'object') {
    return { leads: [] }
  }
  const data = envelope.data as { leads?: LeadRow[] }
  return { leads: data.leads ?? [] }
}

function InboxContent() {
  const searchParams = useSearchParams()
  const tabParam = searchParams.get('tab')
  const tab: InboxFilterTab =
    tabParam === 'sent' ? 'sent' : tabParam === 'got-reply' ? 'got-reply' : 'needs-reply'
  const { data, isLoading } = useSWR('/api/workspace', fetchInbox)
  const leads = useMemo(() => {
    const rows = data?.leads ?? []
    return rows.filter((lead) => (lead.inboxStatus ?? 'needs-reply') === tab)
  }, [data?.leads, tab])
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const selected = leads.find((lead) => lead.id === selectedId) ?? leads[0] ?? null

  return (
    <div className="flex h-full min-h-0 flex-col">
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

      <div className="grid min-h-0 flex-1 lg:grid-cols-[minmax(240px,320px)_1fr]">
        <div className="overflow-y-auto border-b border-[var(--border)] lg:border-b-0 lg:border-r dark:border-[#222226]">
          {isLoading ? (
            <p className="px-6 py-6 text-xs text-[var(--muted)]">Loading conversations…</p>
          ) : leads.length === 0 ? (
            <div className="px-6 py-12 text-center">
              <div className="mx-auto flex size-10 items-center justify-center rounded-full bg-[#fff3d6] dark:bg-[#242428]">
                {tab === 'sent' ? <SendHorizontal size={16} /> : <Inbox size={16} />}
              </div>
              <p className="mt-3 text-sm font-black">No conversations yet</p>
              <p className="mt-1 text-xs text-[var(--muted)]">
                Group webhooks fill the listener roster. 1:1 threads show here after outreach.
              </p>
            </div>
          ) : (
            <ul>
              {leads.map((lead) => {
                const active = selected?.id === lead.id
                return (
                  <li key={lead.id}>
                    <button
                      type="button"
                      onClick={() => setSelectedId(lead.id)}
                      className={classNames(
                        'w-full border-b border-[var(--border)] px-4 py-3 text-left dark:border-[#222226]',
                        active ? 'bg-[#fff8ec] dark:bg-[#1c1c20]' : 'bg-transparent',
                      )}
                    >
                      <p className="text-xs font-black">{lead.name}</p>
                      <p className="mt-0.5 line-clamp-2 text-[11px] text-[var(--muted)]">
                        {lead.preview ?? lead.lastMessage ?? 'No messages yet'}
                      </p>
                    </button>
                  </li>
                )
              })}
            </ul>
          )}
        </div>

        <div className="flex min-h-0 flex-col">
          {selected ? (
            <>
              <div className="border-b border-[var(--border)] px-5 py-3 dark:border-[#222226]">
                <p className="text-sm font-black">{selected.name}</p>
                <p className="text-[11px] text-[var(--muted)]">
                  {[selected.company, selected.channel].filter(Boolean).join(' · ') || 'WhatsApp thread'}
                </p>
              </div>
              <div className="flex-1 space-y-3 overflow-y-auto px-5 py-5">
                {(selected.messages ?? []).length === 0 ? (
                  <p className="text-xs text-[var(--muted)]">No thread yet. Outreach and replies land here.</p>
                ) : (
                  (selected.messages ?? []).map((message) => (
                    <ThreadBubble key={message.id} message={message} />
                  ))
                )}
              </div>
            </>
          ) : (
            <div className="flex flex-1 items-center justify-center px-6 text-center text-xs text-[var(--muted)]">
              Select a conversation
            </div>
          )}
        </div>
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

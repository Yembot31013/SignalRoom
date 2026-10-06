'use client'

import { use } from 'react'
import Link from 'next/link'
import { ArrowLeft, Radio, Users } from 'lucide-react'
import useSWR from 'swr'
import { ListenerAgentChat } from '@/components/agent/listener-agent-chat'
import { Shell } from '@/components/signalroom/shell'
import { WhatsAppIcon, TelegramIcon } from '@/components/signalroom/channel-icons'
import { readApiEnvelope } from '@/lib/http/envelope'

type ListenerPayload = {
  listener: {
    id: string
    slug: string
    name: string
    channel: 'whatsapp' | 'telegram'
    groupName?: string
    status: string
  }
  members: Array<{
    id: string
    name: string
    role?: string
    company: string
    isAdmin?: boolean
    messagesCount: number
    lastSnippet?: string
    status?: string
  }>
  targeting: {
    offer?: string
    customerProblem?: string
    geography: { selected: string[] }
    decisionMakers: { selected: string[] }
  } | null
}

function messageCountLabel(count: number): string {
  return count === 1 ? '1 message' : `${count} messages`
}

async function fetchListener(url: string): Promise<ListenerPayload | null> {
  const response = await fetch(url)
  const payload: unknown = await response.json()
  const envelope = readApiEnvelope(payload)
  if (!envelope?.success || envelope.data === null || typeof envelope.data !== 'object') {
    return null
  }
  return envelope.data as ListenerPayload
}

export default function ListenerPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = use(params)
  const { data, isLoading, error } = useSWR(`/api/listeners/by-slug/${slug}`, fetchListener)

  return (
    <Shell>
      <div className="flex h-full min-h-0 flex-col">
        <header className="shrink-0 border-b border-[var(--border)] px-6 py-4 dark:border-[#222226]">
          <Link
            href="/dashboard"
            className="inline-flex items-center gap-1 text-[11px] font-bold text-[var(--muted)] hover:text-[var(--ink)]"
          >
            <ArrowLeft size={12} /> Dashboard
          </Link>
          {isLoading ? (
            <p className="mt-3 text-sm text-[var(--muted)]">Loading listener…</p>
          ) : !data ? (
            <div className="mt-4">
              <h1 className="text-xl font-black">Listener not found</h1>
              <p className="mt-1 text-xs text-[var(--muted)]">
                This slug isn’t in the current workspace. Create one or switch workspace.
              </p>
              <Link
                href="/listen/new"
                className="mt-4 inline-flex rounded-full bg-[var(--ink)] px-4 py-2 text-xs font-black text-white dark:bg-white dark:text-[#111114]"
              >
                New listener
              </Link>
            </div>
          ) : (
            <div className="mt-2 flex items-start gap-3">
              {data.listener.channel === 'telegram' ? (
                <TelegramIcon className="mt-1 size-5" />
              ) : (
                <WhatsAppIcon className="mt-1 size-5" />
              )}
              <div>
                <h1 className="text-xl font-black tracking-tight">{data.listener.name}</h1>
                <p className="mt-1 text-xs text-[var(--muted)]">
                  {data.listener.groupName ?? data.listener.channel} · {data.listener.status}
                  {data.members.length > 0
                    ? ` · ${data.members.length} members · ${messageCountLabel(
                        data.members.reduce((sum, member) => sum + (member.messagesCount ?? 0), 0),
                      )}`
                    : ''}
                </p>
              </div>
            </div>
          )}
        </header>

        {data ? (
          <div className="grid min-h-0 flex-1 lg:grid-cols-[minmax(300px,1.1fr)_minmax(280px,0.9fr)]">
            <div className="min-h-0 border-b border-[var(--border)] lg:border-b-0 lg:border-r dark:border-[#222226]">
              <ListenerAgentChat listenerId={data.listener.id} />
            </div>

            <div className="min-h-0 space-y-5 overflow-y-auto px-5 py-5">
              <section className="space-y-2">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <Users size={14} />
                    <h2 className="text-sm font-black">Group members</h2>
                  </div>
                  {data.members.length > 0 ? (
                    <p className="text-[11px] text-[var(--muted)]">
                      {data.members.length} members ·{' '}
                      {messageCountLabel(
                        data.members.reduce((sum, member) => sum + (member.messagesCount ?? 0), 0),
                      )}
                    </p>
                  ) : null}
                </div>
                {data.members.length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-[var(--border)] px-4 py-8 text-center">
                    <Radio size={16} className="mx-auto text-[var(--muted)]" />
                    <p className="mt-2 text-xs font-black">No members synced yet</p>
                    <p className="mt-1 text-[11px] text-[var(--muted)]">
                      Roster fills from the channel connection and live group traffic.
                    </p>
                  </div>
                ) : (
                  <ul className="divide-y divide-[var(--border)] rounded-2xl border border-[var(--border)] bg-white dark:divide-[#222226] dark:border-[#222226] dark:bg-[#161619]">
                    {[...data.members]
                      .sort((a, b) => (b.messagesCount ?? 0) - (a.messagesCount ?? 0))
                      .map((member) => (
                        <li key={member.id} className="flex items-start justify-between gap-3 px-4 py-3">
                          <div className="min-w-0">
                            <p className="truncate text-xs font-black">{member.name}</p>
                            <p className="text-[11px] text-[var(--muted)]">
                              {[
                                member.isAdmin ? 'Admin' : null,
                                member.role,
                                member.company,
                              ]
                                .filter(Boolean)
                                .join(' · ') || 'Member'}
                            </p>
                            {member.lastSnippet ? (
                              <p className="mt-1 truncate text-[11px] text-[var(--muted)]">
                                {member.lastSnippet}
                              </p>
                            ) : null}
                          </div>
                          <p className="shrink-0 text-[11px] font-semibold tabular-nums text-[var(--muted)]">
                            {messageCountLabel(member.messagesCount ?? 0)}
                          </p>
                        </li>
                      ))}
                  </ul>
                )}
              </section>

              {data.targeting ? (
                <section className="rounded-2xl border border-[var(--border)] bg-white p-4 dark:border-[#222226] dark:bg-[#161619]">
                  <h2 className="text-sm font-black">Targeting snapshot</h2>
                  {data.targeting.offer ? (
                    <p className="mt-2 text-xs">
                      <span className="font-bold">Offer: </span>
                      {data.targeting.offer}
                    </p>
                  ) : null}
                  {data.targeting.customerProblem ? (
                    <p className="mt-1 text-xs">
                      <span className="font-bold">Problem: </span>
                      {data.targeting.customerProblem}
                    </p>
                  ) : null}
                  <p className="mt-2 text-[11px] text-[var(--muted)]">
                    Geo: {data.targeting.geography.selected.join(', ') || '—'} · Roles:{' '}
                    {data.targeting.decisionMakers.selected.join(', ') || '—'}
                  </p>
                  <Link
                    href="/targeting"
                    className="mt-3 inline-block text-[11px] font-bold underline-offset-2 hover:underline"
                  >
                    Edit targeting
                  </Link>
                </section>
              ) : null}

              {error ? <p className="text-xs text-red-600">Could not refresh listener.</p> : null}
            </div>
          </div>
        ) : null}
      </div>
    </Shell>
  )
}

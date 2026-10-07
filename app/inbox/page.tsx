'use client'

import { Suspense, useMemo, useState } from 'react'
import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import { Inbox, SendHorizontal } from 'lucide-react'
import useSWR from 'swr'
import { Shell } from '@/components/signalroom/shell'
import { classNames, type InboxFilterTab } from '@/components/signalroom/ui'
import { ThreadBubble } from '@/components/inbox/thread-bubble'
import { ProfileAvatar } from '@/components/ui/profile-avatar'
import { readApiEnvelope } from '@/lib/http/envelope'

type LeadRow = {
  id: string
  name: string
  company?: string
  status?: string
  channel?: string
  avatarUrl?: string
  profileAbout?: string
  profileSyncedAt?: string
  inboxStatus?: InboxFilterTab
  leadApproval?: 'pending' | 'approved' | 'skipped'
  outreachDirection?: string
  signalQuote?: string
  signalContext?: string
  reasons?: string[]
  intentScore?: number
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
  const { data, isLoading, mutate } = useSWR('/api/workspace', fetchInbox, {
    refreshInterval: (latest) => {
      const rows = latest?.leads ?? []
      // Poll only while enrichment is still in flight (no sync stamp yet).
      return rows.some((lead) => !lead.avatarUrl && !lead.profileSyncedAt) ? 15_000 : 0
    },
  })
  const leads = useMemo(() => {
    const rows = data?.leads ?? []
    return rows.filter((lead) => (lead.inboxStatus ?? 'needs-reply') === tab)
  }, [data?.leads, tab])
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const selected = leads.find((lead) => lead.id === selectedId) ?? leads[0] ?? null
  const [directionDraft, setDirectionDraft] = useState('')
  const [approveBusy, setApproveBusy] = useState(false)
  const [approveError, setApproveError] = useState<string | null>(null)

  const pendingApproval = selected && (selected.leadApproval ?? 'pending') === 'pending'

  async function approveLead(decision: 'approved' | 'skipped') {
    if (!selected) return
    setApproveBusy(true)
    setApproveError(null)
    try {
      const response = await fetch(`/api/leads/${selected.id}/approve`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          decision,
          outreachDirection: directionDraft.trim() || selected.outreachDirection,
        }),
      })
      const envelope = readApiEnvelope(await response.json())
      if (!envelope?.success) {
        throw new Error(envelope?.error ?? 'Could not update approval')
      }
      setDirectionDraft('')
      await mutate()
    } catch (caught) {
      setApproveError(caught instanceof Error ? caught.message : 'Could not update approval')
    } finally {
      setApproveBusy(false)
    }
  }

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
                      onClick={() => {
                        setSelectedId(lead.id)
                        setDirectionDraft(lead.outreachDirection ?? '')
                        setApproveError(null)
                      }}
                      className={classNames(
                        'w-full border-b border-[var(--border)] px-4 py-3 text-left dark:border-[#222226]',
                        active ? 'bg-[#fff8ec] dark:bg-[#1c1c20]' : 'bg-transparent',
                      )}
                    >
                      <div className="flex items-start gap-2.5">
                        <ProfileAvatar name={lead.name} avatarUrl={lead.avatarUrl} size="md" />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-2">
                            <p className="truncate text-xs font-black">{lead.name}</p>
                            {(lead.leadApproval ?? 'pending') === 'pending' ? (
                              <span className="shrink-0 rounded-full bg-[var(--yellow)]/30 px-1.5 py-0.5 text-[9px] font-bold">
                                Approve
                              </span>
                            ) : null}
                          </div>
                          <p className="mt-0.5 line-clamp-2 text-[11px] text-[var(--muted)]">
                            {lead.outreachDirection ||
                              lead.preview ||
                              lead.lastMessage ||
                              'No messages yet'}
                          </p>
                        </div>
                      </div>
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
              <div className="flex items-center gap-3 border-b border-[var(--border)] px-5 py-3 dark:border-[#222226]">
                <ProfileAvatar name={selected.name} avatarUrl={selected.avatarUrl} size="lg" />
                <div className="min-w-0">
                  <p className="truncate text-sm font-black">{selected.name}</p>
                  <p className="text-[11px] text-[var(--muted)]">
                    {[selected.company, selected.channel].filter(Boolean).join(' · ') ||
                      'WhatsApp thread'}
                    {typeof selected.intentScore === 'number'
                      ? ` · score ${selected.intentScore}`
                      : ''}
                  </p>
                  {selected.profileAbout ? (
                    <p className="mt-0.5 line-clamp-1 text-[10px] text-[var(--muted)]">
                      {selected.profileAbout}
                    </p>
                  ) : null}
                </div>
              </div>

              {pendingApproval ? (
                <div className="space-y-3 border-b border-[var(--border)] bg-[#fff8ec] px-5 py-4 dark:border-[#222226] dark:bg-[#1c1c20]">
                  <p className="text-[10px] font-bold uppercase tracking-wide text-[var(--muted)]">
                    Approve lead · see message direction
                  </p>
                  <p className="text-xs text-[var(--muted)]">
                    First DM does not need a separate approval. You approve the person and the angle —
                    the inbox agent sends and replies from there.
                  </p>
                  {selected.signalQuote ? (
                    <blockquote className="rounded-xl border border-[var(--border)] bg-white px-3 py-2 text-[12px] dark:border-[#222226] dark:bg-[#161619]">
                      “{selected.signalQuote}”
                    </blockquote>
                  ) : null}
                  {selected.signalContext ? (
                    <p className="text-[11px] text-[var(--muted)]">{selected.signalContext}</p>
                  ) : null}
                  {(selected.reasons ?? []).length > 0 ? (
                    <ul className="list-disc space-y-1 pl-4 text-[11px] text-[var(--muted)]">
                      {selected.reasons!.map((reason) => (
                        <li key={reason}>{reason}</li>
                      ))}
                    </ul>
                  ) : null}
                  <label className="block">
                    <span className="text-[11px] font-bold">Outreach direction</span>
                    <textarea
                      value={directionDraft || selected.outreachDirection || ''}
                      onChange={(event) => setDirectionDraft(event.target.value)}
                      rows={3}
                      placeholder="e.g. Fleet ops owner — reference late POD proof from Tuesday, ask how they assign riders today."
                      className="mt-1 w-full resize-none rounded-xl border border-[var(--border)] bg-white px-3 py-2 text-xs outline-none dark:border-[#222226] dark:bg-[#161619]"
                    />
                  </label>
                  {approveError ? <p className="text-[11px] text-red-600">{approveError}</p> : null}
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={approveBusy}
                      onClick={() => void approveLead('approved')}
                      className="rounded-full bg-[var(--yellow)] px-4 py-2 text-[11px] font-bold text-[var(--ink)] disabled:opacity-50"
                    >
                      {approveBusy ? 'Saving…' : 'Approve lead'}
                    </button>
                    <button
                      type="button"
                      disabled={approveBusy}
                      onClick={() => void approveLead('skipped')}
                      className="rounded-full border border-[var(--border)] px-4 py-2 text-[11px] font-bold disabled:opacity-50 dark:border-[#222226]"
                    >
                      Skip
                    </button>
                  </div>
                </div>
              ) : selected.outreachDirection ? (
                <div className="border-b border-[var(--border)] px-5 py-3 text-[11px] text-[var(--muted)] dark:border-[#222226]">
                  <span className="font-bold text-[var(--ink)] dark:text-white">Direction: </span>
                  {selected.outreachDirection}
                </div>
              ) : null}

              <div className="flex-1 space-y-3 overflow-y-auto px-5 py-5">
                {(selected.messages ?? []).length === 0 ? (
                  <p className="text-xs text-[var(--muted)]">
                    {pendingApproval
                      ? 'Approve the lead to let the agent send the first 1:1 along that direction.'
                      : 'No thread yet. Outreach and replies land here.'}
                  </p>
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

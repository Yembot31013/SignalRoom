'use client'

import { use, useState } from 'react'
import Link from 'next/link'
import { ArrowLeft } from 'lucide-react'
import useSWR from 'swr'
import { ListenerAgentChat } from '@/components/agent/listener-agent-chat'
import { ListenerHeaderActions } from '@/components/listen/listener-header-actions'
import { ListenerRadarPanel, type RadarTargeting } from '@/components/listen/listener-radar-panel'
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
    targetingScopeId?: string
  }
  workspace: { id: string }
  members: Array<{
    id: string
    name: string
    channelUserId?: string
    role?: string
    company: string
    isAdmin?: boolean
    avatarUrl?: string
    profileAbout?: string
    profileSyncedAt?: string
    messagesCount: number
    lastSnippet?: string
    status?: string
    aiMindCategory?: string
    aiMindThought?: string
    reasoning?: string
    intentScore?: number
    inboxLeadId?: string
  }>
  targeting: RadarTargeting
  projectTargeting: RadarTargeting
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
  const [radarExpanded, setRadarExpanded] = useState(false)
  const { data, isLoading, error, mutate } = useSWR(`/api/listeners/by-slug/${slug}`, fetchListener, {
    refreshInterval: (latest) => {
      const members = latest?.members ?? []
      // Poll only while enrichment is still in flight (no sync stamp yet).
      const waiting = members.some((member) => !member.avatarUrl && !member.profileSyncedAt)
      return waiting ? 12_000 : 0
    },
  })

  // Only a listener-owned scope may be saved from the brief; never the project default.
  const targetingScopeId =
    data?.listener.targetingScopeId ??
    (data?.targeting && !data.targeting.isDefault ? data.targeting.id : undefined)

  const totalMessages =
    data?.members.reduce((sum, member) => sum + (member.messagesCount ?? 0), 0) ?? 0

  return (
    <Shell>
      <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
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
            <div className="mt-2 flex items-start justify-between gap-3">
              <div className="flex min-w-0 items-start gap-3">
                {data.listener.channel === 'telegram' ? (
                  <TelegramIcon className="mt-1 size-5 shrink-0" />
                ) : (
                  <WhatsAppIcon className="mt-1 size-5 shrink-0" />
                )}
                <div className="min-w-0">
                  <h1 className="text-xl font-black tracking-tight">{data.listener.name}</h1>
                  <p className="mt-1 text-xs text-[var(--muted)]">
                    {data.listener.groupName ?? data.listener.channel} · {data.listener.status}
                    {data.members.length > 0
                      ? ` · ${data.members.length} members · ${messageCountLabel(totalMessages)}`
                      : ''}
                  </p>
                </div>
              </div>
              <ListenerHeaderActions
                listenerId={data.listener.id}
                listenerName={data.listener.name}
                status={data.listener.status}
                onStatusChange={(status) => {
                  void mutate(
                    (current) =>
                      current
                        ? {
                            ...current,
                            listener: { ...current.listener, status },
                          }
                        : current,
                    { revalidate: true },
                  )
                }}
              />
            </div>
          )}
        </header>

        {data ? (
          <div
            className={
              radarExpanded
                ? 'flex min-h-0 flex-1 flex-col overflow-hidden'
                : 'flex min-h-0 flex-1 flex-col overflow-y-auto overscroll-contain lg:grid lg:grid-cols-[minmax(320px,1.15fr)_minmax(340px,0.95fr)] lg:overflow-hidden'
            }
          >
            {!radarExpanded ? (
              <div className="flex min-h-[55vh] min-w-0 flex-col overflow-hidden border-b border-[var(--border)] lg:min-h-0 lg:border-r lg:border-b-0 dark:border-[#222226]">
                <ListenerAgentChat listenerId={data.listener.id} />
              </div>
            ) : null}
            <div
              className={
                radarExpanded
                  ? 'flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden'
                  : 'flex min-h-[55vh] min-w-0 flex-col overflow-hidden lg:min-h-0'
              }
            >
              <ListenerRadarPanel
                channel={data.listener.channel}
                listenerName={data.listener.name}
                members={data.members.map((member) => ({
                  ...member,
                  channelUserId: member.channelUserId ?? member.name,
                }))}
                targeting={data.targeting}
                projectTargeting={data.projectTargeting ?? data.targeting}
                targetingScopeId={targetingScopeId}
                workspaceId={data.workspace.id}
                expanded={radarExpanded}
                onExpandedChange={setRadarExpanded}
                onTargetingSaved={() => void mutate()}
              />
              {error ? (
                <p className="shrink-0 px-5 pb-3 text-xs text-red-600">Could not refresh listener.</p>
              ) : null}
            </div>
          </div>
        ) : null}
      </div>
    </Shell>
  )
}

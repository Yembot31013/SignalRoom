'use client'

import { use, useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import { ArrowLeft } from 'lucide-react'
import useSWR from 'swr'
import { ListenerAgentChat } from '@/components/agent/listener-agent-chat'
import { ListenerHeaderActions } from '@/components/listen/listener-header-actions'
import { ListenerRadarPanel, type RadarTargeting } from '@/components/listen/listener-radar-panel'
import { Shell } from '@/components/signalroom/shell'
import { WhatsAppIcon, TelegramIcon } from '@/components/signalroom/channel-icons'
import { readApiEnvelope } from '@/lib/http/envelope'
import { huntActivityLine, timeAgo } from '@/lib/inbox/display'

type ListenerShell = {
  listener: {
    id: string
    slug: string
    name: string
    channel: 'whatsapp' | 'telegram'
    groupName?: string
    status: string
    targetingScopeId?: string
  }
  workspace: { id: string; name?: string }
  targeting: RadarTargeting
  projectTargeting: RadarTargeting
}

type RadarMemberRow = {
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
  inMind?: boolean
  mindAddedAt?: string
  aiMindUpdatedAt?: string
  proposedDraft?: string
  outreachDirection?: string
  reasoning?: string
  intentScore?: number
  evidenceQuote?: string
  evidenceSnippets?: string[]
  evidenceMessageCount?: number
  behaviorPattern?: string
  inboxLeadId?: string
  inboxThreadLive?: boolean
  outboundScheduledAt?: string
}

function messageCountLabel(count: number): string {
  return count === 1 ? '1 message' : `${count} messages`
}

async function fetchEnvelope<T>(url: string): Promise<T | null> {
  const response = await fetch(url)
  const payload: unknown = await response.json()
  const envelope = readApiEnvelope(payload)
  if (!envelope?.success || envelope.data === null || typeof envelope.data !== 'object') {
    return null
  }
  return envelope.data as T
}

export default function ListenerPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = use(params)
  const [radarExpanded, setRadarExpanded] = useState(false)
  const [agentFocusPrompt, setAgentFocusPrompt] = useState<string | null>(null)
  const [agentFocusKey, setAgentFocusKey] = useState(0)
  const [mindPulse, setMindPulse] = useState(0)

  const {
    data: shell,
    isLoading: shellLoading,
    error: shellError,
    mutate: mutateShell,
  } = useSWR(`/api/listeners/by-slug/${slug}`, (url) => fetchEnvelope<ListenerShell>(url))

  const listenerId = shell?.listener.id
  const {
    data: roster,
    isLoading: membersLoading,
    error: membersError,
    mutate: mutateMembers,
  } = useSWR(
    listenerId ? `/api/listeners/${listenerId}/members` : null,
    (url) =>
      fetchEnvelope<{
        members: RadarMemberRow[]
        total: number
        groupMemberTotal?: number | null
        archive?: {
          messageCount: number
          senderCount: number
          backfillDone: boolean
          chunkCount: number
        } | null
        activity?: {
          timeZone: string
          today: string
          messagesToday: number
          speakersToday: number
          messagesThisWeek: number
          speakersThisWeek: number
        } | null
        sync?: {
          state: string
          updatedAt?: string
          activelyRunning?: boolean
          warning?: string | null
          redFlag?: boolean
          messagesIngested?: number
          participantsUpserted?: number
        } | null
        needsMindReviewCount?: number
        hunt?: {
          status: string
          active: boolean
          evaluated: number
          addedToMind: number
          candidateCount: number
          note: string
          createdAt?: string
          updatedAt?: string
        } | null
      }>(url),
    {
      // Stable roster — profile enrich merges into cache; do not poll/refetch.
      revalidateOnFocus: false,
      revalidateOnReconnect: false,
    },
  )

  const members = roster?.members ?? []
  const sync = roster?.sync ?? null
  const archive = roster?.archive ?? null
  const activity = roster?.activity ?? null
  const groupMemberTotal = roster?.groupMemberTotal ?? null
  const needsMindReviewCount = roster?.needsMindReviewCount ?? 0
  const hunt = roster?.hunt ?? null
  const huntLine = hunt
    ? huntActivityLine({
        status: hunt.status,
        active: hunt.active,
        evaluated: hunt.evaluated,
        addedToMind: hunt.addedToMind,
        candidateCount: hunt.candidateCount,
        updatedAt: hunt.updatedAt,
      })
    : null

  // Soft-refresh while Telegram sync/backfill or background Mind hunt is live.
  useEffect(() => {
    if (!listenerId) return
    const channel = shell?.listener.channel
    const telegramBusy =
      channel === 'telegram' &&
      (sync?.activelyRunning === true || (archive != null && !archive.backfillDone))
    const busy = telegramBusy || hunt?.active === true
    if (!busy) return
    const id = window.setInterval(() => {
      void mutateMembers()
    }, 4000)
    return () => window.clearInterval(id)
  }, [
    listenerId,
    shell?.listener.channel,
    sync?.activelyRunning,
    archive?.backfillDone,
    hunt?.active,
    mutateMembers,
  ])
  const applyProfilePatches = useCallback(
    (
      patches: Array<{
        id: string
        name?: string
        avatarUrl?: string
        profileAbout?: string
        profileSyncedAt?: string
      }>,
    ) => {
      if (patches.length === 0) return
      void mutateMembers(
        (current) => {
          if (!current) return current
          const byId = new Map(patches.map((patch) => [patch.id, patch]))
          return {
            ...current,
            members: current.members.map((member) => {
              const patch = byId.get(member.id)
              if (!patch) return member
              return {
                ...member,
                ...(patch.name ? { name: patch.name } : {}),
                ...(patch.avatarUrl ? { avatarUrl: patch.avatarUrl } : {}),
                ...(patch.profileAbout ? { profileAbout: patch.profileAbout } : {}),
                ...(patch.profileSyncedAt ? { profileSyncedAt: patch.profileSyncedAt } : {}),
              }
            }),
          }
        },
        { revalidate: false },
      )
    },
    [mutateMembers],
  )

  const targetingScopeId =
    shell?.listener.targetingScopeId ??
    (shell?.targeting && !shell.targeting.isDefault ? shell.targeting.id : undefined)

  const totalMessages = members.reduce((sum, member) => sum + (member.messagesCount ?? 0), 0)

  const refreshRoster = useCallback(() => {
    void mutateMembers()
    setMindPulse((pulse) => pulse + 1)
  }, [mutateMembers])

  const softRefreshRoster = useCallback(() => {
    void mutateMembers()
  }, [mutateMembers])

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
          {shellLoading ? (
            <ListenerHeaderSkeleton />
          ) : !shell ? (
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
                {shell.listener.channel === 'telegram' ? (
                  <TelegramIcon className="mt-1 size-5 shrink-0" />
                ) : (
                  <WhatsAppIcon className="mt-1 size-5 shrink-0" />
                )}
                <div className="min-w-0">
                  <h1 className="text-xl font-black tracking-tight">{shell.listener.name}</h1>
                  <p className="mt-1 text-xs text-[var(--muted)]">
                    {shell.listener.groupName ?? shell.listener.channel} · {shell.listener.status}
                    {membersLoading
                      ? ' · loading…'
                      : [
                          members.length > 0
                            ? `${members.length} on roster`
                            : sync?.activelyRunning
                              ? 'syncing now…'
                              : archive && !archive.backfillDone
                                ? 'backfill queued'
                                : null,
                          groupMemberTotal
                            ? `≈${groupMemberTotal.toLocaleString()} in group`
                            : null,
                          archive
                            ? `${archive.messageCount.toLocaleString()} in archive${
                                archive.backfillDone ? '' : '…'
                              }`
                            : totalMessages > 0
                              ? messageCountLabel(totalMessages)
                              : null,
                          activity
                            ? `${activity.messagesToday.toLocaleString()} today · ${activity.messagesThisWeek.toLocaleString()} this week`
                            : null,
                          hunt?.active
                            ? 'hunting now'
                            : hunt?.updatedAt
                              ? `last hunt ${timeAgo(hunt.updatedAt)}`
                              : null,
                        ]
                          .filter(Boolean)
                          .map((part) => ` · ${part}`)
                          .join('')}
                  </p>
                  {huntLine ? (
                    <p className="mt-1 text-[11px] text-[var(--muted)]" title={huntLine.title}>
                      {huntLine.label}
                    </p>
                  ) : null}
                  {activity ? (
                    <div className="mt-2 flex flex-wrap gap-2">
                      <ActivityStat
                        label="Today"
                        messages={activity.messagesToday}
                        speakers={activity.speakersToday}
                      />
                      <ActivityStat
                        label="This week"
                        messages={activity.messagesThisWeek}
                        speakers={activity.speakersThisWeek}
                      />
                      <span className="self-center text-[10px] text-[var(--muted)]/70">
                        Incoming group msgs · {activity.timeZone.replace(/_/g, ' ')}
                        {shell.listener.channel === 'whatsapp' ? ' · from webhooks' : ''}
                      </span>
                    </div>
                  ) : null}
                  <p className="mt-1 text-[10px] leading-relaxed text-[var(--muted)]/80">
                    Roster = speakers + sample (for Mind). Full history lives in the searchable
                    message archive
                    {shell.listener.channel === 'telegram'
                      ? ' — Sync resumes from a cursor in the background (closing this tab does not wipe progress).'
                      : ' — WhatsApp past chat needs a .txt export; new messages land as people chat.'}
                  </p>
                  {shell.listener.channel === 'telegram' &&
                  (sync?.redFlag ||
                    sync?.activelyRunning ||
                    sync?.warning ||
                    (archive && !archive.backfillDone)) ? (
                    <p
                      className={`mt-1.5 text-[11px] font-semibold ${
                        sync?.redFlag
                          ? 'text-red-500'
                          : sync?.activelyRunning
                            ? 'text-sky-600 dark:text-sky-400'
                            : 'text-amber-600 dark:text-amber-400'
                      }`}
                    >
                      {sync?.redFlag
                        ? `Telegram sync paused — ${sync.warning || 'Rate limit. Retry later.'}`
                        : sync?.activelyRunning
                          ? 'Sync pass running now (live). Archive count updates as pages land.'
                          : archive && !archive.backfillDone
                            ? `Recent history still coming in (${archive.messageCount.toLocaleString()} stored). Keeps going in the background.`
                            : sync?.warning}
                    </p>
                  ) : null}
                </div>
              </div>
              <ListenerHeaderActions
                listenerId={shell.listener.id}
                listenerName={shell.listener.name}
                status={shell.listener.status}
                channel={shell.listener.channel}
                syncState={sync?.state ?? null}
                syncActivelyRunning={sync?.activelyRunning === true}
                archiveBackfillDone={archive?.backfillDone ?? null}
                onNameChange={(name) => {
                  void mutateShell(
                    (current) =>
                      current
                        ? {
                            ...current,
                            listener: { ...current.listener, name },
                          }
                        : current,
                    { revalidate: false },
                  )
                }}
                onStatusChange={(status) => {
                  void mutateShell(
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
                onSyncStarted={() => {
                  void mutateMembers(
                    (current) =>
                      current
                        ? {
                            ...current,
                            sync: {
                              state: 'running',
                              activelyRunning: true,
                              warning: 'Sync pass running now…',
                              redFlag: false,
                              messagesIngested: current.sync?.messagesIngested ?? 0,
                              participantsUpserted: current.sync?.participantsUpserted ?? 0,
                            },
                          }
                        : current,
                    { revalidate: true },
                  )
                }}
              />
            </div>
          )}
        </header>

        {shell ? (
          <div
            className={
              radarExpanded
                ? 'flex min-h-0 flex-1 flex-col overflow-hidden'
                : 'flex min-h-0 flex-1 flex-col overflow-y-auto overscroll-contain lg:grid lg:grid-cols-[minmax(320px,1.15fr)_minmax(340px,0.95fr)] lg:overflow-hidden'
            }
          >
            {!radarExpanded ? (
              <div className="flex min-h-[55vh] min-w-0 flex-col overflow-hidden border-b border-[var(--border)] lg:min-h-0 lg:border-r lg:border-b-0 dark:border-[#222226]">
                <ListenerAgentChat
                  listenerId={shell.listener.id}
                  focusPrompt={agentFocusPrompt}
                  focusKey={agentFocusKey}
                  onRosterMutated={refreshRoster}
                />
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
                channel={shell.listener.channel}
                listenerId={shell.listener.id}
                listenerName={shell.listener.name}
                members={members.map((member) => ({
                  ...member,
                  channelUserId: member.channelUserId ?? member.name,
                }))}
                membersLoading={membersLoading}
                targeting={shell.targeting}
                projectTargeting={shell.projectTargeting ?? shell.targeting}
                targetingScopeId={targetingScopeId}
                workspaceId={shell.workspace.id}
                expanded={radarExpanded}
                onExpandedChange={setRadarExpanded}
                onTargetingSaved={() => void mutateShell()}
                onProfilesUpdated={applyProfilePatches}
                onMindChanged={refreshRoster}
                onSoftRefresh={softRefreshRoster}
                mindPulse={mindPulse}
                needsMindReviewCount={needsMindReviewCount}
                hunt={hunt}
                onFocusMember={(member) => {
                  setRadarExpanded(false)
                  setAgentFocusPrompt(
                    `Focus on member ${member.id} (${member.name} / ${member.channelUserId}). Use getMemberHistory, then updateMemberMind or proposeLead if useful.`,
                  )
                  setAgentFocusKey((key) => key + 1)
                }}
              />
              {shellError || membersError ? (
                <p className="shrink-0 px-5 pb-3 text-xs text-red-600">
                  {membersError ? 'Could not load members.' : 'Could not refresh listener.'}
                </p>
              ) : null}
            </div>
          </div>
        ) : shellLoading ? (
          <ListenerBodySkeleton />
        ) : null}
      </div>
    </Shell>
  )
}

function ListenerHeaderSkeleton() {
  return (
    <div className="mt-3 flex items-start justify-between gap-3" aria-busy="true" aria-label="Loading listener">
      <div className="flex min-w-0 items-start gap-3">
        <div className="mt-1 size-5 shrink-0 animate-pulse rounded-md bg-[#ece5d8] dark:bg-[#25252d]" />
        <div className="min-w-0 space-y-2">
          <div className="h-6 w-48 animate-pulse rounded-md bg-[#ece5d8] dark:bg-[#25252d]" />
          <div className="h-3 w-72 max-w-full animate-pulse rounded-md bg-[#ece5d8] dark:bg-[#25252d]" />
        </div>
      </div>
      <div className="flex shrink-0 gap-2">
        <div className="h-8 w-20 animate-pulse rounded-full bg-[#ece5d8] dark:bg-[#25252d]" />
        <div className="h-8 w-20 animate-pulse rounded-full bg-[#ece5d8] dark:bg-[#25252d]" />
      </div>
    </div>
  )
}

function ListenerBodySkeleton() {
  return (
    <div
      className="flex min-h-0 flex-1 flex-col lg:grid lg:grid-cols-[minmax(320px,1.15fr)_minmax(340px,0.95fr)]"
      aria-busy="true"
    >
      <div className="flex min-h-[55vh] flex-col gap-3 border-b border-[var(--border)] p-5 lg:min-h-0 lg:border-r lg:border-b-0 dark:border-[#222226]">
        <div className="h-4 w-32 animate-pulse rounded bg-[#ece5d8] dark:bg-[#25252d]" />
        <div className="min-h-0 flex-1 animate-pulse rounded-2xl bg-[#f3efe4] dark:bg-[#1a1a20]" />
        <div className="h-11 animate-pulse rounded-2xl bg-[#ece5d8] dark:bg-[#25252d]" />
      </div>
      <RadarMembersSkeleton />
    </div>
  )
}

function ActivityStat({
  label,
  messages,
  speakers,
}: {
  label: string
  messages: number
  speakers: number
}) {
  return (
    <div className="inline-flex items-baseline gap-1.5 rounded-full border border-[var(--border)] bg-white px-2.5 py-1 dark:border-[#222226] dark:bg-[#161619]">
      <span className="text-[10px] font-bold uppercase tracking-wide text-[var(--muted)]">
        {label}
      </span>
      <span className="text-[12px] font-black tabular-nums text-[var(--ink)] dark:text-white">
        {messages.toLocaleString()}
      </span>
      <span className="text-[10px] text-[var(--muted)]">msgs</span>
      <span className="text-[10px] text-[var(--muted)]/50">·</span>
      <span className="text-[11px] font-bold tabular-nums text-[var(--ink)] dark:text-white">
        {speakers.toLocaleString()}
      </span>
      <span className="text-[10px] text-[var(--muted)]">speakers</span>
    </div>
  )
}

function RadarMembersSkeleton() {
  return (
    <div className="flex min-h-[55vh] flex-col gap-3 p-5 lg:min-h-0" aria-busy="true" aria-label="Loading members">
      <div className="h-10 animate-pulse rounded-xl bg-[#ece5d8] dark:bg-[#25252d]" />
      <div className="h-24 animate-pulse rounded-2xl bg-[#f3efe4] dark:bg-[#1a1a20]" />
      <div className="space-y-2">
        {Array.from({ length: 5 }).map((_, index) => (
          <div
            key={index}
            className="flex items-center gap-3 rounded-xl border border-[var(--border)] p-3 dark:border-[#222226]"
          >
            <div className="size-8 shrink-0 animate-pulse rounded-full bg-[#ece5d8] dark:bg-[#25252d]" />
            <div className="min-w-0 flex-1 space-y-2">
              <div className="h-3 w-2/3 animate-pulse rounded bg-[#ece5d8] dark:bg-[#25252d]" />
              <div className="h-2.5 w-1/3 animate-pulse rounded bg-[#ece5d8] dark:bg-[#25252d]" />
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}

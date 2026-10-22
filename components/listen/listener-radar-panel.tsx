'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { useSWRConfig } from 'swr'
import {
  Check,
  Clock,
  Flame,
  Loader2,
  Maximize2,
  Minimize2,
  Search,
  Sparkles,
  Table,
  Target,
  Users,
  X,
  Zap,
} from 'lucide-react'
import { readApiEnvelope } from '@/lib/http/envelope'
import { ListenerTargetingBrief } from '@/components/listen/listener-targeting-brief'
import { WhatsAppIcon, TelegramIcon } from '@/components/signalroom/channel-icons'
import { classNames } from '@/components/signalroom/ui'
import { EmptyState } from '@/components/ui/empty-state'
import { ProfileAvatar } from '@/components/ui/profile-avatar'
import { SendEtaChip, SendEtaLine } from '@/components/schedule/send-eta-chip'
import { PROFILE_PAGE_SIZE, needsProfileRefresh } from '@/lib/channels/profile-freshness'
import { displayHandle, contactCardTitle, memberDisplayName } from '@/lib/channels/display-handle'
import { isWaSendableHandle, waSendableHandle } from '@/lib/channels/sendable-handle'
import { formatSignalRoleLabel } from '@/lib/agent/signal-role'
import { huntActivityLine, mindTimestampLine, timeAgo } from '@/lib/inbox/display'
import type { TargetingBriefSource } from '@/lib/listeners/targeting-brief'

export type RadarMember = {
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
  needsMindReview?: boolean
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
  /** Dynamic role label for Mind filters (fleet | shipper | unclear | …). */
  signalRole?: string
  /** Operator-facing thinking flow from the last Mind judgment. */
  mindThinking?: string
  inboxLeadId?: string
  /** Linked lead is already a live thread — not a pending first DM. */
  inboxThreadLive?: boolean
  outboundScheduledAt?: string
}

export type RadarTargeting = TargetingBriefSource | null

type RightTab = 'targeting' | 'radar'
type RadarSubTab = 'roster' | 'mind'
type StatusFilter = 'all' | 'high-intent' | 'evaluating' | 'reached-out' | 'excluded' | 'passive'
type ChartMode = 'active-leads' | 'speaking' | 'silent'
type ActivityFilter = 'all' | 'speaking' | 'silent'

const DONUT_R = 44
const DONUT_C = 2 * Math.PI * DONUT_R

export function ListenerRadarPanel({
  channel,
  listenerId,
  listenerName,
  members,
  membersLoading = false,
  targeting,
  projectTargeting,
  targetingScopeId,
  workspaceId,
  expanded = false,
  onExpandedChange,
  onTargetingSaved,
  onProfilesUpdated,
  onFocusMember,
  onMindChanged,
  onSoftRefresh,
  mindPulse = 0,
  needsMindReviewCount = 0,
  hunt = null,
}: {
  channel: 'whatsapp' | 'telegram'
  listenerId?: string
  listenerName: string
  members: RadarMember[]
  membersLoading?: boolean
  /** Listener-scope targeting (project values fill any empty fields). */
  targeting: RadarTargeting
  projectTargeting: RadarTargeting
  targetingScopeId?: string
  workspaceId?: string
  expanded?: boolean
  onExpandedChange?: (expanded: boolean) => void
  onTargetingSaved?: () => void
  onProfilesUpdated?: (
    patches: Array<{
      id: string
      name?: string
      avatarUrl?: string
      profileAbout?: string
      profileSyncedAt?: string
    }>,
  ) => void
  onFocusMember?: (member: RadarMember) => void
  /** After Mind approve / skip so parent can revalidate members. */
  onMindChanged?: () => void
  /** Quiet roster revalidate (no Mind-tab switch) while background live-eval runs. */
  onSoftRefresh?: () => void
  /** Bumped when agent tools mutate Mind — switches to the Mind tab. */
  mindPulse?: number
  /** Speakers waiting for AI review (Telegram pipeline). */
  needsMindReviewCount?: number
  /** Background hunt status from members API. */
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
}) {
  const [rightTab, setRightTab] = useState<RightTab>('targeting')
  const [radarSubTab, setRadarSubTab] = useState<RadarSubTab>('roster')
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all')
  const [activityFilter, setActivityFilter] = useState<ActivityFilter>('all')
  const [chartMode, setChartMode] = useState<ChartMode>('active-leads')
  const [query, setQuery] = useState('')
  const [rosterVisible, setRosterVisible] = useState(PROFILE_PAGE_SIZE)
  const [mindVisible, setMindVisible] = useState(PROFILE_PAGE_SIZE)
  const [mindReadyOnly, setMindReadyOnly] = useState(true)
  const [mindRoleFilter, setMindRoleFilter] = useState<string>('all')
  const [bulkBusy, setBulkBusy] = useState(false)
  const [bulkError, setBulkError] = useState<string | null>(null)
  /** Member ids already sent to enrich this session — never re-hit Wasender for them. */
  const attemptedRef = useRef(new Set<string>())
  const enrichInFlightRef = useRef(false)
  const { mutate: globalMutate } = useSWRConfig()

  const stats = useMemo(() => {
    const counts = {
      total: members.length,
      highIntent: 0,
      evaluating: 0,
      reached: 0,
      excluded: 0,
      passive: 0,
      speaking: 0,
      silent: 0,
      messages: 0,
    }
    for (const member of members) {
      counts.messages += member.messagesCount ?? 0
      const msgs = member.messagesCount ?? 0
      if (msgs > 0) counts.speaking += 1
      else counts.silent += 1
      if (member.status === 'high-intent') counts.highIntent += 1
      else if (member.status === 'evaluating') counts.evaluating += 1
      else if (member.status === 'reached-out') counts.reached += 1
      else if (member.status === 'excluded') counts.excluded += 1
      else counts.passive += 1
    }
    return counts
  }, [members])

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

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase()
    return members
      .filter((member) => {
        if (statusFilter !== 'all' && (member.status ?? 'passive') !== statusFilter) return false
        if (activityFilter === 'speaking' && (member.messagesCount ?? 0) <= 0) return false
        if (activityFilter === 'silent' && (member.messagesCount ?? 0) > 0) return false
        if (!needle) return true
        const hay = [
          member.name,
          member.channelUserId,
          member.company,
          member.role,
          member.lastSnippet,
          member.aiMindThought,
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase()
        return hay.includes(needle)
      })
      .sort((a, b) => {
        const byCount = (b.messagesCount ?? 0) - (a.messagesCount ?? 0)
        if (byCount !== 0) return byCount
        return a.id.localeCompare(b.id)
      })
  }, [members, query, statusFilter, activityFilter])

  const mindFeedAll = useMemo(
    () =>
      [...members]
        .filter((member) => {
          if (member.inMind !== true) return false
          // Never surface LID / junk WA ids on Mind — quality over volume.
          if (channel === 'whatsapp' && !isWaSendableHandle(member.channelUserId || '')) {
            return false
          }
          return true
        })
        .sort((a, b) => {
          const aReady = isReadyToApprove(a) ? 1 : 0
          const bReady = isReadyToApprove(b) ? 1 : 0
          if (aReady !== bReady) return bReady - aReady
          return (b.messagesCount ?? 0) - (a.messagesCount ?? 0)
        }),
    [members, channel],
  )

  const hasPendingMindEval = useMemo(
    () =>
      members.some(
        (member) => member.needsMindReview === true || member.status === 'evaluating',
      ),
    [members],
  )

  // Soft-poll only while a live-eval is in flight so after() success/failure lands
  // in Mind without a hard refresh (and without forever-polling the roster).
  useEffect(() => {
    if (!onSoftRefresh || !hasPendingMindEval) return
    const id = window.setInterval(() => onSoftRefresh(), 8000)
    return () => window.clearInterval(id)
  }, [onSoftRefresh, hasPendingMindEval])
  const mindRoleOptions = useMemo(() => {
    const counts = new Map<string, number>()
    for (const member of mindFeedAll) {
      const role = (member.signalRole || 'unclear').trim().toLowerCase() || 'unclear'
      counts.set(role, (counts.get(role) ?? 0) + 1)
    }
    return [...counts.entries()]
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .map(([role, count]) => ({ role, count }))
  }, [mindFeedAll])

  const mindFeed = useMemo(() => {
    let rows = mindFeedAll
    if (mindReadyOnly) rows = rows.filter((member) => isReadyToApprove(member))
    if (mindRoleFilter !== 'all') {
      rows = rows.filter(
        (member) =>
          (member.signalRole || 'unclear').trim().toLowerCase() === mindRoleFilter,
      )
    }
    return rows
  }, [mindFeedAll, mindReadyOnly, mindRoleFilter])
  const pendingApproveCount = useMemo(
    () =>
      mindFeedAll.filter((member) => {
        if (!isReadyToApprove(member)) return false
        if (channel === 'whatsapp' && !isWaSendableHandle(member.channelUserId || '')) {
          return false
        }
        return true
      }).length,
    [mindFeedAll, channel],
  )

  useEffect(() => {
    if (mindPulse <= 0) return
    setRightTab('radar')
    setRadarSubTab('mind')
  }, [mindPulse])

  const visibleRoster = useMemo(
    () => filtered.slice(0, rosterVisible),
    [filtered, rosterVisible],
  )
  const visibleMind = useMemo(() => mindFeed.slice(0, mindVisible), [mindFeed, mindVisible])
  const enrichPageIds = useMemo(() => {
    const page =
      rightTab === 'radar' && radarSubTab === 'mind'
        ? visibleMind
        : visibleRoster.length > 0
          ? visibleRoster
          : members.slice(0, PROFILE_PAGE_SIZE)
    return page.map((member) => member.id).join(',')
  }, [rightTab, radarSubTab, visibleMind, visibleRoster, members])

  // Reset pages when filters change so "show more" stays predictable.
  useEffect(() => {
    setRosterVisible(PROFILE_PAGE_SIZE)
  }, [query, statusFilter, activityFilter])

  useEffect(() => {
    setMindVisible(PROFILE_PAGE_SIZE)
  }, [members.length])

  // Enrich visible page once per member id — merge patches into cache, never re-fetch roster.
  useEffect(() => {
    if (!listenerId || channel !== 'whatsapp' || membersLoading || enrichInFlightRef.current) return
    if (!enrichPageIds) return
    const idList = enrichPageIds.split(',').filter(Boolean)
    const byId = new Map(members.map((member) => [member.id, member]))
    const needs = idList
      .map((id) => byId.get(id))
      .filter((member): member is RadarMember => Boolean(member))
      .filter(
        (member) =>
          !attemptedRef.current.has(member.id) &&
          needsProfileRefresh({
            avatarUrl: member.avatarUrl,
            profileSyncedAt: member.profileSyncedAt,
          }),
      )
      .slice(0, PROFILE_PAGE_SIZE)
    if (needs.length === 0) return

    for (const member of needs) attemptedRef.current.add(member.id)
    enrichInFlightRef.current = true
    void (async () => {
      try {
        const response = await fetch(`/api/listeners/${listenerId}/enrich-profiles`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ memberIds: needs.map((member) => member.id) }),
        })
        if (!response.ok) return
        const payload: unknown = await response.json()
        const data =
          payload &&
          typeof payload === 'object' &&
          'data' in payload &&
          payload.data &&
          typeof payload.data === 'object'
            ? (payload.data as {
                members?: Array<{
                  id: string
                  name?: string
                  avatarUrl?: string
                  profileAbout?: string
                  profileSyncedAt?: string
                }>
              })
            : null
        if (data?.members?.length) onProfilesUpdated?.(data.members)
      } catch {
        // Keep attempted ids so we do not hammer Wasender on transient errors.
      } finally {
        enrichInFlightRef.current = false
      }
    })()
  }, [listenerId, channel, membersLoading, enrichPageIds, members, onProfilesUpdated])

  const toggleExpanded = () => {
    onExpandedChange?.(!expanded)
  }

  const onLegendStatus = (filter: StatusFilter) => {
    setChartMode('active-leads')
    setActivityFilter('all')
    setStatusFilter(filter)
  }

  const onLegendActivity = (filter: ActivityFilter) => {
    setChartMode(filter === 'all' ? 'speaking' : filter)
    setStatusFilter('all')
    setActivityFilter(filter)
  }

  return (
    <aside className="flex min-h-0 flex-1 flex-col overflow-hidden bg-[#fffcf7] dark:bg-[#111114]">
      <div className="shrink-0 px-4 pt-4 sm:px-5 sm:pt-5">
        <div className="flex items-center gap-1 rounded-xl bg-[#ece5d8] p-1 dark:bg-[#1c1c22]">
          <TabButton
            active={rightTab === 'targeting'}
            onClick={() => setRightTab('targeting')}
            icon={<Target size={13} />}
            label="Targeting Brief"
          />
          <TabButton
            active={rightTab === 'radar'}
            onClick={() => setRightTab('radar')}
            icon={<Users size={13} />}
            label="Member Radar & Mind"
            badge={String(members.length)}
          />
        </div>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-4 sm:px-5 custom-scrollbar">
        {/* Kept mounted (hidden) so unsaved brief edits survive tab switches. */}
        <div hidden={rightTab !== 'targeting'}>
          <ListenerTargetingBrief
            key={targetingScopeId ?? 'project'}
            listenerName={listenerName}
            project={projectTargeting}
            listener={targeting}
            targetingScopeId={targetingScopeId}
            workspaceId={workspaceId}
            listenerId={listenerId}
            onSaved={onTargetingSaved}
          />
        </div>
        {rightTab === 'radar' ? (
          <div className="space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="text-sm font-black">Group Member Radar & Mind</h3>
                  <span className="rounded-full bg-[#f48a5b]/15 px-2 py-0.5 text-[10px] font-black text-[#c2410c] dark:bg-[#f48a5b]/20 dark:text-[#f48a5b]">
                    {membersLoading && members.length === 0 ? '…' : members.length} on roster
                  </span>
                </div>
                <p className="mt-0.5 text-xs text-[var(--muted)]">
                  How the AI evaluates each number — signals, exclusions, and outreach readiness.
                </p>
              </div>
              {onExpandedChange ? (
                <button
                  type="button"
                  onClick={toggleExpanded}
                  className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-[var(--border)] bg-white px-2.5 py-1.5 text-[10px] font-extrabold dark:border-[#2a2a30] dark:bg-[#161619]"
                >
                  {expanded ? (
                    <>
                      <Minimize2 size={12} /> Split View
                    </>
                  ) : (
                    <>
                      <Maximize2 size={12} /> Full Screen
                    </>
                  )}
                </button>
              ) : null}
            </div>

            {channel === 'telegram' ? (
              <div className="rounded-2xl border border-[#b3e5fc] bg-[#e1f5fe]/80 px-3 py-2.5 text-[11px] leading-relaxed text-[#01579b] dark:border-sky-900/50 dark:bg-sky-950/30 dark:text-sky-200">
                <span className="font-black">Lean roster:</span> speakers + sample for Mind — not every
                silent member. Bots / admins / owners are excluded when avoid-admins is on. Full chat
                history is in the searchable message archive; the agent keyword-searches it.
              </div>
            ) : null}

            <div className="flex items-center gap-1 rounded-xl border border-transparent bg-[#ece5d8] p-1 dark:border-[#26262b] dark:bg-[#1a1a20]">
              <TabButton
                active={radarSubTab === 'roster'}
                onClick={() => setRadarSubTab('roster')}
                icon={<Table size={13} />}
                label="Group Numbers Roster"
                badge={String(members.length)}
              />
              <TabButton
                active={radarSubTab === 'mind'}
                onClick={() => setRadarSubTab('mind')}
                icon={<Sparkles size={13} className="text-[#f48a5b]" />}
                label="AI Mind & Insights"
                badge={
                  pendingApproveCount > 0
                    ? `${pendingApproveCount} ready`
                    : String(mindFeed.length)
                }
              />
            </div>

            {membersLoading && members.length === 0 ? (
              <div className="space-y-2" aria-busy="true" aria-label="Loading members">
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
            ) : radarSubTab === 'roster' ? (
              <div className="space-y-3">
                <RosterDonut
                  chartMode={chartMode}
                  onChartModeChange={(mode) => {
                    setChartMode(mode)
                    if (mode === 'active-leads') {
                      setActivityFilter('all')
                    } else {
                      setStatusFilter('all')
                      setActivityFilter(mode === 'speaking' ? 'speaking' : 'silent')
                    }
                  }}
                  stats={stats}
                  statusFilter={statusFilter}
                  activityFilter={activityFilter}
                  onLegendStatus={onLegendStatus}
                  onLegendActivity={onLegendActivity}
                />

                <div className="relative">
                  <Search
                    size={13}
                    className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-[var(--muted)]"
                  />
                  <input
                    value={query}
                    onChange={(event) => setQuery(event.target.value)}
                    placeholder="Search phone, name, snippet…"
                    className="w-full rounded-xl border border-[var(--border)] bg-white py-2 pr-3 pl-8 text-xs outline-none dark:border-[#222226] dark:bg-[#161619]"
                  />
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {(
                    [
                      ['all', `All (${stats.total})`],
                      ['high-intent', `High intent (${stats.highIntent})`],
                      ['evaluating', `Evaluating (${stats.evaluating})`],
                      ['reached-out', `Reached (${stats.reached})`],
                      ['excluded', `Excluded (${stats.excluded})`],
                      ['passive', `Passive (${stats.passive})`],
                    ] as const
                  ).map(([id, label]) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => {
                        setActivityFilter('all')
                        setStatusFilter(id)
                      }}
                      className={classNames(
                        'rounded-full px-2.5 py-1 text-[10px] font-black transition',
                        statusFilter === id && activityFilter === 'all'
                          ? 'bg-[var(--ink)] text-white dark:bg-white dark:text-[#111114]'
                          : 'border border-[var(--border)] bg-white text-[var(--muted)] dark:border-[#222226] dark:bg-[#161619]',
                      )}
                    >
                      {label}
                    </button>
                  ))}
                </div>

                <RosterTable channel={channel} members={visibleRoster} />
                {filtered.length > rosterVisible ? (
                  <button
                    type="button"
                    onClick={() => setRosterVisible((n) => n + PROFILE_PAGE_SIZE)}
                    className="w-full rounded-xl border border-dashed border-[var(--border)] bg-white py-2.5 text-xs font-black text-[var(--ink)] transition hover:bg-[#fff9eb] dark:border-[#2a2a30] dark:bg-[#161619] dark:text-white dark:hover:bg-[#1c1c22]"
                  >
                    Show more · {filtered.length - rosterVisible} remaining
                  </button>
                ) : null}
              </div>
            ) : (
              <>
                {huntLine || needsMindReviewCount > 0 ? (
                  <p
                    className="rounded-xl border border-[#b3e5fc] bg-[#e1f5fe]/80 px-3 py-2 text-[11px] leading-relaxed text-[#01579b] dark:border-sky-900/50 dark:bg-sky-950/30 dark:text-sky-200"
                    title={huntLine?.title}
                  >
                    {huntLine
                      ? huntLine.label
                      : `${needsMindReviewCount} speaker${needsMindReviewCount === 1 ? '' : 's'} waiting for AI review — draining automatically.`}
                    {huntLine && needsMindReviewCount > 0
                      ? ` ${needsMindReviewCount} also waiting for review.`
                      : null}
                  </p>
                ) : null}
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setMindReadyOnly((value) => !value)
                      setMindVisible(PROFILE_PAGE_SIZE)
                    }}
                    className={classNames(
                      'rounded-full px-3 py-1.5 text-[10px] font-black',
                      mindReadyOnly
                        ? 'bg-[var(--ink)] text-white dark:bg-white dark:text-[#111114]'
                        : 'border border-[var(--border)] bg-white text-[var(--muted)] dark:border-[#222226] dark:bg-[#161619]',
                    )}
                  >
                    Needs approval only
                    {pendingApproveCount > 0 ? ` (${pendingApproveCount})` : ''}
                  </button>
                  {mindRoleOptions.length > 0 ? (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          setMindRoleFilter('all')
                          setMindVisible(PROFILE_PAGE_SIZE)
                        }}
                        className={classNames(
                          'rounded-full px-3 py-1.5 text-[10px] font-black capitalize',
                          mindRoleFilter === 'all'
                            ? 'bg-[var(--ink)] text-white dark:bg-white dark:text-[#111114]'
                            : 'border border-[var(--border)] bg-white text-[var(--muted)] dark:border-[#222226] dark:bg-[#161619]',
                        )}
                      >
                        All roles ({mindFeedAll.length})
                      </button>
                      {mindRoleOptions.map(({ role, count }) => (
                        <button
                          key={role}
                          type="button"
                          onClick={() => {
                            setMindRoleFilter(role)
                            setMindVisible(PROFILE_PAGE_SIZE)
                          }}
                          className={classNames(
                            'rounded-full px-3 py-1.5 text-[10px] font-black',
                            mindRoleFilter === role
                              ? 'bg-[#c2410c] text-white'
                              : 'border border-[var(--border)] bg-white text-[var(--muted)] dark:border-[#222226] dark:bg-[#161619]',
                          )}
                        >
                          {formatSignalRoleLabel(role)} ({count})
                        </button>
                      ))}
                    </>
                  ) : null}
                  <button
                    type="button"
                    disabled={!listenerId || pendingApproveCount === 0 || bulkBusy}
                    aria-busy={bulkBusy}
                    onClick={() => {
                      if (!listenerId || pendingApproveCount === 0) return
                      setBulkBusy(true)
                      setBulkError(null)
                      const ids = mindFeedAll
                        .filter((member) => {
                          if (!isReadyToApprove(member)) return false
                          if (
                            channel === 'whatsapp' &&
                            !isWaSendableHandle(member.channelUserId || '')
                          ) {
                            return false
                          }
                          return true
                        })
                        .map((member) => member.id)
                        .slice(0, 40)
                      void (async () => {
                        try {
                          const response = await fetch(
                            `/api/listeners/${listenerId}/members/approve-bulk`,
                            {
                              method: 'POST',
                              headers: { 'Content-Type': 'application/json' },
                              body: JSON.stringify({ memberIds: ids }),
                            },
                          )
                          const envelope = readApiEnvelope(await response.json())
                          if (!envelope?.success) {
                            throw new Error(envelope?.error ?? 'Bulk schedule failed')
                          }
                          onMindChanged?.()
                          void globalMutate('/api/workspace')
                        } catch (caught) {
                          setBulkError(
                            caught instanceof Error ? caught.message : 'Bulk schedule failed',
                          )
                        } finally {
                          setBulkBusy(false)
                        }
                      })()
                    }}
                    className="inline-flex items-center gap-1.5 rounded-full bg-[#f48a5b] px-3 py-1.5 text-[10px] font-black text-white disabled:opacity-50"
                  >
                    {bulkBusy ? <Loader2 size={11} className="animate-spin" /> : <Check size={11} />}
                    Approve all & schedule
                  </button>
                </div>
                {bulkError ? (
                  <p className="rounded-xl bg-red-50 px-3 py-2 text-[11px] text-red-700 dark:bg-red-950/40 dark:text-red-200">
                    {bulkError}
                  </p>
                ) : null}
                <MindFeed
                  channel={channel}
                  listenerId={listenerId}
                  members={visibleMind}
                  huntActive={hunt?.active === true}
                  huntUpdatedAt={hunt?.updatedAt}
                  needsMindReviewCount={needsMindReviewCount}
                  onFocusMember={onFocusMember}
                  onMindChanged={onMindChanged}
                />
                {mindFeed.length > mindVisible ? (
                  <button
                    type="button"
                    onClick={() => setMindVisible((n) => n + PROFILE_PAGE_SIZE)}
                    className="w-full rounded-xl border border-dashed border-[var(--border)] bg-white py-2.5 text-xs font-black text-[var(--ink)] transition hover:bg-[#fff9eb] dark:border-[#2a2a30] dark:bg-[#161619] dark:text-white dark:hover:bg-[#1c1c22]"
                  >
                    Show more · {mindFeed.length - mindVisible} remaining
                  </button>
                ) : null}
              </>
            )}
          </div>
        ) : null}
      </div>
    </aside>
  )
}

type DonutStats = {
  total: number
  highIntent: number
  evaluating: number
  reached: number
  excluded: number
  passive: number
  speaking: number
  silent: number
}

function RosterDonut({
  chartMode,
  onChartModeChange,
  stats,
  statusFilter,
  activityFilter,
  onLegendStatus,
  onLegendActivity,
}: {
  chartMode: ChartMode
  onChartModeChange: (mode: ChartMode) => void
  stats: DonutStats
  statusFilter: StatusFilter
  activityFilter: ActivityFilter
  onLegendStatus: (filter: StatusFilter) => void
  onLegendActivity: (filter: ActivityFilter) => void
}) {
  const segments = useMemo(() => {
    if (chartMode === 'speaking' || chartMode === 'silent') {
      const total = Math.max(stats.speaking + stats.silent, 1)
      return [
        { key: 'speaking', value: stats.speaking, color: '#8bd450', label: 'Speaking', filter: 'speaking' as const },
        { key: 'silent', value: stats.silent, color: '#c4b89a', label: 'Silent', filter: 'silent' as const },
      ].filter((s) => s.value > 0 || total === 1)
    }
    return [
      { key: 'high-intent', value: stats.highIntent, color: '#673ab7', label: 'High intent', filter: 'high-intent' as const },
      { key: 'evaluating', value: stats.evaluating, color: '#0288d1', label: 'Evaluating', filter: 'evaluating' as const },
      { key: 'reached-out', value: stats.reached, color: '#f48a5b', label: 'Reached', filter: 'reached-out' as const },
      { key: 'passive', value: stats.passive, color: '#c4b89a', label: 'Passive', filter: 'passive' as const },
      { key: 'excluded', value: stats.excluded, color: '#9e9e9e', label: 'Excluded', filter: 'excluded' as const },
    ].filter((s) => s.value > 0)
  }, [chartMode, stats])

  const totalForChart =
    chartMode === 'speaking' || chartMode === 'silent'
      ? Math.max(stats.speaking + stats.silent, 1)
      : Math.max(stats.total, 1)

  const arcs = useMemo(() => {
    let offset = 0
    return segments.map((segment) => {
      const fraction = segment.value / totalForChart
      const arc = fraction * DONUT_C
      const item = { ...segment, arc, offset }
      offset += arc
      return item
    })
  }, [segments, totalForChart])

  return (
    <div className="rounded-2xl border border-[var(--border)] bg-white p-3 dark:border-[#222226] dark:bg-[#161619]">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-[10px] font-black uppercase tracking-wide text-[var(--muted)]">Roster breakdown</p>
        <div className="flex gap-1 rounded-lg bg-[#ece5d8] p-0.5 dark:bg-[#222226]">
          {(
            [
              ['active-leads', 'Active Leads'],
              ['speaking', 'Speaking'],
              ['silent', 'Silent'],
            ] as const
          ).map(([mode, label]) => (
            <button
              key={mode}
              type="button"
              onClick={() => onChartModeChange(mode)}
              className={classNames(
                'rounded-md px-2 py-1 text-[9px] font-black transition',
                chartMode === mode
                  ? 'bg-white text-[var(--ink)] shadow-xs dark:bg-[#282832] dark:text-white'
                  : 'text-[var(--muted)]',
              )}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <div className="mt-3 flex flex-col items-center gap-4 sm:flex-row sm:items-start">
        <div className="relative shrink-0">
          <svg width="120" height="120" viewBox="0 0 100 100" className="block">
            <circle
              cx="50"
              cy="50"
              r={DONUT_R}
              fill="none"
              stroke="#ece5d8"
              strokeWidth="10"
              className="dark:stroke-[#222226]"
            />
            <g transform="rotate(-90 50 50)">
              {arcs.map((segment) => {
                const gap = DONUT_C - segment.arc
                return (
                  <circle
                    key={segment.key}
                    cx="50"
                    cy="50"
                    r={DONUT_R}
                    fill="none"
                    stroke={segment.color}
                    strokeWidth="10"
                    strokeLinecap="butt"
                    strokeDasharray={`${segment.arc} ${gap}`}
                    strokeDashoffset={-segment.offset}
                  />
                )
              })}
            </g>
          </svg>
          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
            <span className="text-lg font-black tabular-nums">{stats.total}</span>
            <span className="text-[8px] font-bold uppercase tracking-wide text-[var(--muted)]">Profiles</span>
          </div>
        </div>

        <ul className="flex flex-1 flex-wrap gap-x-3 gap-y-1.5 text-[10px]">
          {chartMode === 'active-leads'
            ? segments.map((segment) => (
                <li key={segment.key}>
                  <button
                    type="button"
                    onClick={() => onLegendStatus(segment.filter as StatusFilter)}
                    className={classNames(
                      'inline-flex items-center gap-1.5 font-bold transition',
                      statusFilter === segment.filter
                        ? 'text-[var(--ink)] underline dark:text-white'
                        : 'text-[var(--muted)] hover:text-[var(--ink)] dark:hover:text-white',
                    )}
                  >
                    <span
                      className="size-2 rounded-full"
                      style={{ backgroundColor: segment.color }}
                    />
                    {segment.label} ({segment.value})
                  </button>
                </li>
              ))
            : segments.map((segment) => (
                <li key={segment.key}>
                  <button
                    type="button"
                    onClick={() => onLegendActivity(segment.filter as ActivityFilter)}
                    className={classNames(
                      'inline-flex items-center gap-1.5 font-bold transition',
                      activityFilter === segment.filter
                        ? 'text-[var(--ink)] underline dark:text-white'
                        : 'text-[var(--muted)] hover:text-[var(--ink)] dark:hover:text-white',
                    )}
                  >
                    <span
                      className="size-2 rounded-full"
                      style={{ backgroundColor: segment.color }}
                    />
                    {segment.label} ({segment.value})
                  </button>
                </li>
              ))}
        </ul>
      </div>
    </div>
  )
}

function RosterTable({
  channel,
  members,
}: {
  channel: 'whatsapp' | 'telegram'
  members: RadarMember[]
}) {
  if (members.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-[var(--border)] bg-[#faf6ee]/55 dark:border-[#2a2a30] dark:bg-[#141418]/80">
        <EmptyState
          icon={<Search size={22} strokeWidth={1.75} />}
          title="No matches"
          body="Try another filter or clear search to see the full roster."
          accent="warm"
          compact
        />
      </div>
    )
  }

  return (
    <div className="overflow-hidden rounded-xl border border-[var(--border)] bg-white dark:border-[#222226] dark:bg-[#161619]">
      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-left text-xs">
          <thead>
            <tr className="border-b border-[var(--border)] bg-[#faf6ee] text-[10px] font-black uppercase tracking-wider text-[var(--muted)] dark:border-[#222226] dark:bg-[#1a1a20]">
              <th className="px-3 py-2.5">Phone & member</th>
              <th className="px-3 py-2.5">Role</th>
              <th className="px-3 py-2.5 text-center">Msgs</th>
              <th className="px-3 py-2.5">AI status</th>
              <th className="px-3 py-2.5 text-center">Score</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#f0ece3] dark:divide-[#222226]">
            {members.map((member) => {
              const phone = displayHandle(member.channelUserId || member.name)
              const label = memberDisplayName(member.name, member.channelUserId || member.name)
              return (
                <tr key={member.id} className="hover:bg-[#fffef8] dark:hover:bg-[#1c1c22]">
                  <td className="px-3 py-2.5 align-middle whitespace-nowrap">
                    <div className="flex items-center gap-2.5">
                      <ProfileAvatar name={label} avatarUrl={member.avatarUrl} size="sm" />
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          {channel === 'whatsapp' ? (
                            <WhatsAppIcon className="size-3 shrink-0 text-[#25D366]" />
                          ) : (
                            <TelegramIcon className="size-3 shrink-0 text-[#229ED9]" />
                          )}
                          <span className="truncate text-xs font-black">
                            {channel === 'whatsapp'
                              ? contactCardTitle({
                                  name: member.name,
                                  channelUserId: member.channelUserId || member.name,
                                  company: member.company,
                                })
                              : label}
                          </span>
                        </div>
                        <p className="text-[11px] font-bold text-[var(--muted)]">
                          {channel === 'whatsapp' && !isWaSendableHandle(member.channelUserId || '')
                            ? 'No WhatsApp number'
                            : phone}
                          {member.isAdmin ? ' · Admin' : ''}
                        </p>
                      </div>
                    </div>
                  </td>
                  <td className="px-3 py-2.5 align-middle whitespace-nowrap">
                    <p className="font-bold">{member.company || '—'}</p>
                    <p className="text-[10px] text-[var(--muted)]">{member.role || 'Member'}</p>
                  </td>
                  <td className="px-3 py-2.5 text-center align-middle">
                    <span className="inline-flex min-w-[28px] justify-center rounded-full bg-[#f3efe4] px-2 py-0.5 text-[10px] font-black dark:bg-[#25252d]">
                      {member.messagesCount}
                    </span>
                  </td>
                  <td className="px-3 py-2.5 align-middle whitespace-nowrap">
                    <StatusPill status={member.status ?? 'passive'} />
                  </td>
                  <td className="px-3 py-2.5 text-center align-middle tabular-nums font-black">
                    {typeof member.intentScore === 'number' ? member.intentScore : '—'}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </div>
  )
}

function isReadyToApprove(member: RadarMember): boolean {
  if (member.inboxThreadLive) return false
  if (member.status === 'reached-out' || member.aiMindCategory === 'already-reached') {
    return false
  }
  if (member.outboundScheduledAt) return false
  if (member.aiMindCategory === 'excluded' || member.status === 'excluded') return false
  const hasDraft = Boolean(member.proposedDraft?.trim())
  const hasDirection = Boolean(member.outreachDirection?.trim())
  if (member.inboxLeadId) return hasDraft && hasDirection
  return (
    hasDraft &&
    hasDirection &&
    (member.aiMindCategory === 'should-reach' || member.status === 'high-intent')
  )
}

function MindFeed({
  channel,
  listenerId,
  members,
  huntActive = false,
  huntUpdatedAt,
  needsMindReviewCount = 0,
  onFocusMember,
  onMindChanged,
}: {
  channel: 'whatsapp' | 'telegram'
  listenerId?: string
  members: RadarMember[]
  huntActive?: boolean
  huntUpdatedAt?: string
  needsMindReviewCount?: number
  onFocusMember?: (member: RadarMember) => void
  onMindChanged?: () => void
}) {
  const [busyId, setBusyId] = useState<string | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)
  const [evidenceOpenId, setEvidenceOpenId] = useState<string | null>(null)
  const [now, setNow] = useState(() => new Date())
  const { mutate: globalMutate } = useSWRConfig()

  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 30_000)
    return () => window.clearInterval(id)
  }, [])

  async function decide(member: RadarMember, decision: 'approved' | 'skipped') {
    if (!listenerId || busyId) return
    setBusyId(member.id)
    setActionError(null)
    try {
      const response = await fetch(
        `/api/listeners/${listenerId}/members/${member.id}/approve`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            decision,
            draft: member.proposedDraft,
            outreachDirection: member.outreachDirection,
          }),
        },
      )
      const envelope = readApiEnvelope(await response.json())
      if (!envelope?.success) {
        throw new Error(envelope?.error ?? 'Could not update approval')
      }
      onMindChanged?.()
      void globalMutate('/api/workspace')
    } catch (caught) {
      setActionError(caught instanceof Error ? caught.message : 'Could not update approval')
    } finally {
      setBusyId(null)
    }
  }

  if (members.length === 0) {
    const pipelineBusy = huntActive || needsMindReviewCount > 0
    const lastHuntHint =
      !huntActive && huntUpdatedAt
        ? ` Last hunt ${timeAgo(huntUpdatedAt, now)}.`
        : ''
    return (
      <div className="rounded-2xl border border-dashed border-[var(--border)] bg-[#faf6ee]/55 dark:border-[#2a2a30] dark:bg-[#141418]/80">
        <EmptyState
          icon={<Sparkles size={22} strokeWidth={1.75} />}
          title="Mind is empty"
          body={
            pipelineBusy
              ? huntActive
                ? 'Hunting speakers in the background from the archive. Strong fits land here automatically — no need to ask the agent.'
                : `${needsMindReviewCount} speaker${needsMindReviewCount === 1 ? '' : 's'} waiting for AI review. Cards appear here as evaluations finish.`
              : channel === 'telegram'
                ? `Once history sync has enough messages, a background hunt fills Mind with strong fits. You can still ask the agent to dig deeper.${lastHuntHint}`
                : `Ask the agent to search the roster, evaluate speakers, and add insights here.${lastHuntHint}`
          }
          hint={
            pipelineBusy
              ? 'This tab updates as the hunt runs.'
              : channel === 'telegram'
                ? 'Try Sync if history is still landing, or ask: “Who needs review?”'
                : 'Try: “Who needs review?” or attach a chat export.'
          }
          accent="mind"
        />
      </div>
    )
  }

  return (
    <div className="space-y-3">
      <p className="rounded-xl border border-[#ffe0c8] bg-[#fff6ee] px-3 py-2 text-[11px] leading-relaxed text-[#9a3412] dark:border-[#3a2a20] dark:bg-[#1c1612] dark:text-[#fdba74]">
        People with a draft are ready for your call.{' '}
        <span className="font-black">Approve & schedule</span> queues the first 1:1 into their local
        send window (see Schedule). Delivery happens in-window — then inbox owns the thread.
      </p>
      {actionError ? (
        <p className="rounded-xl bg-red-50 px-3 py-2 text-[11px] text-red-700 dark:bg-red-950/40 dark:text-red-200">
          {actionError}
        </p>
      ) : null}
      <ul className="space-y-3">
        {members.map((member) => {
          const rawHandle = member.channelUserId || member.name
          const sendable =
            channel === 'whatsapp' ? waSendableHandle(rawHandle) : displayHandle(rawHandle)
          const title =
            channel === 'whatsapp'
              ? contactCardTitle({
                  name: member.name,
                  channelUserId: rawHandle,
                  company: member.company,
                })
              : memberDisplayName(member.name, rawHandle)
          const canDm =
            channel !== 'whatsapp' || Boolean(sendable)
          const inThread =
            member.status === 'reached-out' ||
            member.aiMindCategory === 'already-reached' ||
            member.inboxThreadLive === true
          const ready = isReadyToApprove(member) && canDm && !inThread
          const scheduled = Boolean(member.outboundScheduledAt)
          const mindStamp = mindTimestampLine({
            mindAddedAt: member.mindAddedAt,
            aiMindUpdatedAt: member.aiMindUpdatedAt,
            now,
          })
          return (
            <li
              key={member.id}
              className={classNames(
                'rounded-2xl border bg-white p-3 dark:bg-[#161619]',
                ready
                  ? 'border-[#f48a5b]/70 dark:border-[#f48a5b]/40'
                  : 'border-[var(--border)] dark:border-[#222226]',
              )}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex min-w-0 items-start gap-2.5">
                  <ProfileAvatar name={title} avatarUrl={member.avatarUrl} size="md" />
                  <div className="min-w-0">
                    <p className="truncate text-xs font-black">{title}</p>
                    <p className="text-[11px] text-[var(--muted)]">
                      {sendable ? (
                        <span className="font-mono">{sendable}</span>
                      ) : channel === 'whatsapp' ? (
                        'No WhatsApp number'
                      ) : (
                        displayHandle(rawHandle)
                      )}
                      {' · '}
                      {channel === 'whatsapp' ? 'WA' : 'TG'}
                    </p>
                    {channel === 'whatsapp' && !canDm ? (
                      <p className="mt-0.5 text-[10px] font-bold text-amber-700 dark:text-amber-400">
                        No WhatsApp number — cannot DM (archive name-only card)
                      </p>
                    ) : null}
                    {member.profileAbout ? (
                      <p className="mt-0.5 line-clamp-1 text-[10px] text-[var(--muted)]">
                        {member.profileAbout}
                      </p>
                    ) : null}
                  </div>
                </div>
                <div className="flex shrink-0 flex-col items-end gap-1">
                  {ready ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-[#fff3d6] px-2 py-0.5 text-[9px] font-black text-[#9a3412] dark:bg-[#3a2a10] dark:text-[#fdba74]">
                      <Check size={9} /> Ready to approve
                    </span>
                  ) : null}
                  {member.signalRole ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-[#fff3d6] px-2 py-0.5 text-[9px] font-black text-[#9a3412] dark:bg-[#3a2a10] dark:text-[#fdba74]">
                      <Zap size={9} /> {formatSignalRoleLabel(member.signalRole)}
                    </span>
                  ) : null}
                  {scheduled && member.outboundScheduledAt && !inThread ? (
                    <SendEtaChip scheduledAt={member.outboundScheduledAt} now={now} />
                  ) : null}
                  {/* Hide “Evaluating” when the card is already ready — avoids mixed signals. */}
                  {ready && (member.status ?? '') === 'evaluating' ? null : (
                    <StatusPill status={member.status ?? 'passive'} />
                  )}
                </div>
              </div>
              {(() => {
                const hero =
                  member.evidenceQuote?.trim() || member.lastSnippet?.trim() || ''
                const support = member.evidenceSnippets ?? []
                const grounded = member.evidenceMessageCount ?? 0
                const evidenceOpen = evidenceOpenId === member.id
                if (!hero) return null
                return (
                  <div className="mt-2 space-y-1.5">
                    <blockquote className="rounded-xl bg-[#faf6ee] px-3 py-2 text-[12px] dark:bg-[#1a1a20]">
                      “{hero}”
                    </blockquote>
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 px-0.5">
                      {grounded > 1 ? (
                        <span className="text-[9px] font-bold text-[var(--muted)]">
                          Grounded in {grounded} of their messages
                        </span>
                      ) : null}
                      {support.length > 0 || grounded > 1 ? (
                        <button
                          type="button"
                          onClick={() =>
                            setEvidenceOpenId((id) => (id === member.id ? null : member.id))
                          }
                          className="text-[10px] font-bold text-[#c2410c] underline-offset-2 hover:underline dark:text-[#fdba74]"
                        >
                          {evidenceOpen ? 'Hide full evidence' : 'See full evidence'}
                        </button>
                      ) : null}
                    </div>
                    {evidenceOpen ? (
                      <div className="space-y-1.5 rounded-xl border border-[var(--border)] bg-white/70 px-3 py-2 dark:border-[#222226] dark:bg-[#141418]">
                        {member.behaviorPattern ? (
                          <p className="text-[10px] text-[var(--muted)]">
                            <span className="font-bold text-[var(--ink)] dark:text-white">
                              Pattern:
                            </span>{' '}
                            {member.behaviorPattern}
                          </p>
                        ) : null}
                        {support.length > 0 ? (
                          <ul className="space-y-1.5">
                            {support.map((line) => (
                              <li
                                key={line.slice(0, 48)}
                                className="text-[11px] leading-relaxed text-[var(--ink)] dark:text-zinc-200"
                              >
                                “{line}”
                              </li>
                            ))}
                          </ul>
                        ) : (
                          <p className="text-[10px] text-[var(--muted)]">
                            Hero quote above is the strongest line from their hydrated history.
                          </p>
                        )}
                      </div>
                    ) : null}
                  </div>
                )
              })()}
              <div className="mt-2 rounded-xl border border-[var(--border)] px-3 py-2 dark:border-[#222226]">
                <div className="flex items-center justify-between gap-2">
                  <p className="flex items-center gap-1 text-[10px] font-black uppercase tracking-wide text-[#f48a5b]">
                    <Sparkles size={11} /> AI Mind Analysis
                  </p>
                  {mindStamp ? (
                    <p
                      className="shrink-0 text-[9px] font-medium text-[var(--muted)]"
                      title={mindStamp.title}
                    >
                      {mindStamp.label}
                    </p>
                  ) : null}
                </div>
                {!inThread && member.mindThinking?.trim() ? (
                  <p className="mt-1.5 rounded-lg border border-dashed border-[var(--border)] bg-[#faf6ee]/60 px-2.5 py-1.5 text-[11px] leading-relaxed text-[var(--ink)] dark:border-[#2a2a30] dark:bg-[#141418] dark:text-zinc-200">
                    <span className="font-bold text-[#c2410c] dark:text-[#fdba74]">
                      Thinking:
                    </span>{' '}
                    {member.mindThinking.trim()}
                  </p>
                ) : null}
                <p className="mt-1 text-[11px] leading-relaxed">
                  {inThread
                    ? member.aiMindThought ||
                      'Already in inbox. New group lines stay on that thread — not another first DM.'
                    : member.aiMindThought || member.reasoning || 'No analysis yet.'}
                </p>
                {inThread && member.inboxLeadId ? (
                  <p className="mt-1.5 text-[11px] leading-relaxed text-[var(--muted)]">
                    This is not a new first DM.{' '}
                    <a
                      href={`/inbox?lead=${member.inboxLeadId}`}
                      className="font-bold text-[#c2410c] underline-offset-2 hover:underline dark:text-[#fdba74]"
                    >
                      Open the inbox thread
                    </a>
                  </p>
                ) : null}
                {!inThread && !member.proposedDraft?.trim() && member.needsMindReview ? (
                  <p className="mt-1.5 text-[11px] leading-relaxed text-[var(--muted)]">
                    Still rewriting this card — Approve appears when a full draft is ready.
                  </p>
                ) : null}
                {member.behaviorPattern && !inThread ? (
                  <p className="mt-1.5 text-[10px] text-[var(--muted)]">
                    <span className="font-bold text-[var(--ink)] dark:text-white">Pattern:</span>{' '}
                    {member.behaviorPattern}
                  </p>
                ) : null}
                {member.outreachDirection && !inThread ? (
                  <p className="mt-1.5 text-[10px] text-[var(--muted)]">
                    <span className="font-bold text-[var(--ink)] dark:text-white">Direction:</span>{' '}
                    {member.outreachDirection}
                  </p>
                ) : null}
                {member.proposedDraft && !inThread ? (
                  <p className="mt-2 rounded-lg bg-[#faf6ee] px-2.5 py-2 text-[11px] leading-relaxed dark:bg-[#1a1a20]">
                    <span className="font-bold">Draft:</span> {member.proposedDraft}
                  </p>
                ) : null}
                {scheduled && member.outboundScheduledAt && !inThread ? (
                  <SendEtaLine
                    scheduledAt={member.outboundScheduledAt}
                    now={now}
                    className="mt-2"
                  />
                ) : null}
                {ready && listenerId ? (
                  <div className="mt-3 flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={busyId === member.id}
                      aria-busy={busyId === member.id}
                      onClick={() => void decide(member, 'approved')}
                      className="inline-flex items-center gap-1.5 rounded-full bg-[var(--ink)] px-3 py-1.5 text-[10px] font-black text-white disabled:opacity-50 dark:bg-white dark:text-[#111114]"
                    >
                      {busyId === member.id ? (
                        <Loader2 size={11} className="animate-spin" />
                      ) : (
                        <Check size={11} />
                      )}
                      Approve & schedule
                    </button>
                    <button
                      type="button"
                      disabled={busyId === member.id}
                      aria-busy={busyId === member.id}
                      onClick={() => void decide(member, 'skipped')}
                      className="rounded-full border border-[var(--border)] px-3 py-1.5 text-[10px] font-bold text-[var(--muted)] disabled:opacity-50 dark:border-[#333]"
                    >
                      Skip for now
                    </button>
                  </div>
                ) : null}
                {!ready && !inThread && !member.proposedDraft && onFocusMember ? (
                  <button
                    type="button"
                    onClick={() => onFocusMember(member)}
                    className="mt-2 text-[10px] font-bold text-[var(--muted)] underline-offset-2 hover:text-[var(--ink)] hover:underline dark:hover:text-white"
                  >
                    Ask agent to draft & propose
                  </button>
                ) : null}
                {onFocusMember ? (
                  <button
                    type="button"
                    onClick={() => onFocusMember(member)}
                    className="mt-2 block text-[10px] font-bold text-[var(--muted)] underline-offset-2 hover:text-[var(--ink)] hover:underline dark:hover:text-white"
                  >
                    Open in agent chat
                  </button>
                ) : null}
              </div>
            </li>
          )
        })}
      </ul>
    </div>
  )
}

function StatusPill({ status }: { status: string }) {
  if (status === 'high-intent') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-[#f1ebff] px-2 py-0.5 text-[9px] font-black text-[#673ab7] dark:bg-[#673ab7]/20 dark:text-purple-300">
        <Zap size={9} /> High intent
      </span>
    )
  }
  if (status === 'reached-out') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-[#ffe8d9] px-2 py-0.5 text-[9px] font-black text-[#c2410c] dark:bg-[#c2410c]/20 dark:text-[#f48a5b]">
        <Flame size={9} /> Reached
      </span>
    )
  }
  if (status === 'evaluating') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-[#e1f5fe] px-2 py-0.5 text-[9px] font-black text-[#0277bd] dark:bg-sky-950/40 dark:text-sky-300">
        <Clock size={9} /> Evaluating
      </span>
    )
  }
  if (status === 'excluded') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-[#eeeeee] px-2 py-0.5 text-[9px] font-black text-[#616161] dark:bg-zinc-800/50 dark:text-zinc-400">
        <X size={9} /> Excluded
      </span>
    )
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-[#f3efe4] px-2 py-0.5 text-[9px] font-black text-[var(--muted)] dark:bg-[#25252d]">
      Passive
    </span>
  )
}

function TabButton({
  active,
  onClick,
  icon,
  label,
  badge,
}: {
  active: boolean
  onClick: () => void
  icon: React.ReactNode
  label: string
  badge?: string
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={classNames(
        'flex flex-1 items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-extrabold transition',
        active
          ? 'bg-white text-[var(--ink)] shadow-xs dark:bg-[#282832] dark:text-white'
          : 'text-[var(--muted)] hover:text-[var(--ink)] dark:text-[#8c8c9a] dark:hover:text-white',
      )}
    >
      {icon}
      <span className="truncate">{label}</span>
      {badge ? (
        <span className="rounded-full bg-[#f48a5b] px-1.5 py-0.5 text-[9px] font-black text-white">
          {badge}
        </span>
      ) : null}
    </button>
  )
}

import { evaluateMemberMind } from '@/lib/agent/evaluate-member'
import {
  assembleWaveSpeakers,
  planSearchAngles,
  type WaveHit,
} from '@/lib/agent/in-room-search-wave'
import { getMessageArchive, searchMessageArchive } from '@/lib/channels/message-archive'
import { isWaSendableHandle } from '@/lib/channels/sendable-handle'
import { promoteArchiveSpeaker } from '@/lib/hunt/promote-archive-speaker'
import { createId } from '@/lib/ids'
import {
  getListenerHuntJob,
  isActiveHuntStatus,
  listHuntJobQueue,
  saveHuntJob,
} from '@/lib/repos/hunt-job-repo'
import {
  getListener,
  getMember,
  getTargetingScope,
  listMembers,
  saveMember,
} from '@/lib/repos'
import {
  HUNT_EVALS_PER_TICK,
  HUNT_MAX_CANDIDATES,
  HUNT_MAX_JOBS_PER_TICK,
  nowIso,
  type HuntCandidate,
  type HuntJob,
} from '@/lib/schemas'

export type StartBackgroundHuntInput = {
  workspaceId: string
  listenerId: string
  reason: string
  extraQueries?: string[]
  /** When true, cancel any active hunt and start fresh. Default: replace. */
  replace?: boolean
}

export type StartBackgroundHuntResult =
  | {
      ok: true
      jobId: string
      status: HuntJob['status']
      candidateCount: number
      angles: Array<{ label: string; query: string }>
      note: string
      replacedJobId?: string
    }
  | { ok: false; note: string; jobId?: string; status?: HuntJob['status'] }

export async function startBackgroundHunt(
  input: StartBackgroundHuntInput,
): Promise<StartBackgroundHuntResult> {
  const listener = await getListener(input.listenerId)
  if (!listener || listener.workspaceId !== input.workspaceId) {
    return { ok: false, note: 'Listener not found.' }
  }

  const existing = await getListenerHuntJob(input.listenerId)
  if (existing && isActiveHuntStatus(existing.status) && input.replace === false) {
    return {
      ok: false,
      jobId: existing.id,
      status: existing.status,
      note: `A hunt is already ${existing.status} (${existing.stats.evaluated}/${existing.candidates.length} evaluated). Pass replace or cancel first.`,
    }
  }

  const archive = await getMessageArchive(input.listenerId)
  const targeting = listener.targetingScopeId
    ? await getTargetingScope(listener.targetingScopeId)
    : null

  const angles = planSearchAngles({
    purpose: listener.purposePrompt || targeting?.purpose,
    customerProblem: targeting?.customerProblem,
    offer: targeting?.offer,
    painTriggers: targeting?.painTriggers?.selected,
    positiveCriteria: targeting?.positiveCriteria,
    decisionMakers: targeting?.decisionMakers?.selected,
    extraQueries: input.extraQueries,
    maxAngles: 3,
  })

  if (!archive || archive.messageCount === 0) {
    return {
      ok: false,
      note:
        'No searchable archive yet. WhatsApp: ingest a .txt export first. Telegram: sync history, then retry.',
    }
  }

  const roster = await listMembers(input.listenerId)
  const byHandle = new Map(roster.map((row) => [row.channelUserId, row]))
  const hits: WaveHit[] = []

  // Deep wave: scan most of the archive (not only the newest window) so old
  // logistics posts still surface as hunt candidates.
  const deepChunks = Math.max(archive.chunkCount || 0, 40)
  for (const angle of angles) {
    const found = await searchMessageArchive(archive, angle.query, {
      limit: 28,
      maxChunks: deepChunks,
    })
    for (const row of found) {
      const member = byHandle.get(row.senderId)
      hits.push({
        handle: row.senderId,
        name: row.senderName,
        text: row.text,
        time: row.sentAt,
        angle: angle.label,
        source: 'archive',
        memberId: member?.id,
      })
    }
  }

  const speakers = assembleWaveSpeakers(hits, HUNT_MAX_CANDIDATES)
  const candidates: HuntCandidate[] = []
  const seen = new Set<string>()

  for (const speaker of speakers) {
    const key = speaker.handle.toLowerCase()
    if (seen.has(key)) continue
    seen.add(key)

    const rosterMember =
      (speaker.memberId ? roster.find((row) => row.id === speaker.memberId) : undefined) ??
      byHandle.get(speaker.handle)

    if (rosterMember?.inMind === true) continue
    if (rosterMember?.isBot) continue
    if (
      rosterMember?.status === 'reached-out' ||
      rosterMember?.aiMindCategory === 'already-reached'
    ) {
      continue
    }

    candidates.push({
      handle: speaker.handle,
      name: speaker.name,
      memberId: speaker.memberId ?? rosterMember?.id,
      sampleQuote: speaker.sampleQuotes[0],
      angles: speaker.angles,
    })
    if (candidates.length >= HUNT_MAX_CANDIDATES) break
  }

  if (candidates.length === 0) {
    return {
      ok: false,
      note: 'No new hunt candidates from the archive wave (everyone already in Mind, reached, or no keyword hits).',
    }
  }

  const now = nowIso()
  const job: HuntJob = {
    id: createId('hunt'),
    workspaceId: input.workspaceId,
    listenerId: input.listenerId,
    status: 'queued',
    reason: input.reason.trim().slice(0, 280),
    angles,
    candidates,
    cursor: 0,
    stats: { scanned: 0, evaluated: 0, addedToMind: 0, skipped: 0 },
    createdAt: now,
    updatedAt: now,
  }

  await saveHuntJob(job)

  return {
    ok: true,
    jobId: job.id,
    status: job.status,
    candidateCount: candidates.length,
    angles,
    replacedJobId:
      existing && isActiveHuntStatus(existing.status) ? existing.id : undefined,
    note: `Background hunt queued · ${candidates.length} candidates · cron will evaluate ~${HUNT_EVALS_PER_TICK} per tick. Ask getHuntStatus anytime.`,
  }
}

export async function cancelBackgroundHunt(listenerId: string): Promise<{
  ok: boolean
  note: string
  jobId?: string
}> {
  const job = await getListenerHuntJob(listenerId)
  if (!job) return { ok: false, note: 'No hunt job for this listener.' }
  if (!isActiveHuntStatus(job.status)) {
    return { ok: true, jobId: job.id, note: `Hunt already ${job.status}.` }
  }
  await saveHuntJob({ ...job, status: 'cancelled' })
  return { ok: true, jobId: job.id, note: 'Background hunt cancelled.' }
}

export async function getBackgroundHuntStatus(listenerId: string): Promise<{
  found: boolean
  job?: HuntJob
  note: string
}> {
  const job = await getListenerHuntJob(listenerId)
  if (!job) return { found: false, note: 'No background hunt for this listener.' }
  const remaining = Math.max(0, job.candidates.length - job.cursor)
  return {
    found: true,
    job,
    note: `Hunt ${job.status} · scanned ${job.stats.scanned}, evaluated ${job.stats.evaluated}, added ${job.stats.addedToMind}, skipped ${job.stats.skipped} · ${remaining} left.`,
  }
}

export type HuntTickResult = {
  jobsProcessed: number
  evaluated: number
  addedToMind: number
  skipped: number
  doneJobs: number
}

/** Cron entry: process up to N active hunt jobs, M evaluates each. */
export async function processHuntJobsTick(options?: {
  maxJobs?: number
  batchSize?: number
}): Promise<HuntTickResult> {
  const maxJobs = options?.maxJobs ?? HUNT_MAX_JOBS_PER_TICK
  const batchSize = options?.batchSize ?? HUNT_EVALS_PER_TICK
  const queue = await listHuntJobQueue()
  const summary: HuntTickResult = {
    jobsProcessed: 0,
    evaluated: 0,
    addedToMind: 0,
    skipped: 0,
    doneJobs: 0,
  }

  for (const listenerId of queue.slice(0, maxJobs)) {
    const before = await getListenerHuntJob(listenerId)
    if (!before || !isActiveHuntStatus(before.status)) {
      continue
    }
    const after = await processHuntJobBatch(before, batchSize)
    summary.jobsProcessed += 1
    summary.evaluated += after.stats.evaluated - before.stats.evaluated
    summary.addedToMind += after.stats.addedToMind - before.stats.addedToMind
    summary.skipped += after.stats.skipped - before.stats.skipped
    if (after.status === 'done' || after.status === 'failed') {
      summary.doneJobs += 1
    }
  }

  return summary
}

async function processHuntJobBatch(job: HuntJob, batchSize: number): Promise<HuntJob> {
  let next: HuntJob = {
    ...job,
    status: 'running',
    stats: { ...job.stats },
  }

  try {
    let processed = 0
    while (processed < batchSize && next.cursor < next.candidates.length) {
      const candidate = next.candidates[next.cursor]!
      next = {
        ...next,
        cursor: next.cursor + 1,
        stats: {
          ...next.stats,
          scanned: next.stats.scanned + 1,
        },
      }
      const outcome = await processOneCandidate(next.listenerId, candidate)
      if (outcome === 'added') {
        next = {
          ...next,
          stats: {
            ...next.stats,
            evaluated: next.stats.evaluated + 1,
            addedToMind: next.stats.addedToMind + 1,
          },
        }
      } else if (outcome === 'evaluated') {
        next = {
          ...next,
          stats: {
            ...next.stats,
            evaluated: next.stats.evaluated + 1,
          },
        }
      } else {
        next = {
          ...next,
          stats: {
            ...next.stats,
            skipped: next.stats.skipped + 1,
          },
        }
      }
      processed += 1
    }

    if (next.cursor >= next.candidates.length) {
      next = { ...next, status: 'done' }
    }
    return saveHuntJob(next)
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    return saveHuntJob({
      ...next,
      status: 'failed',
      error: message.slice(0, 400),
    })
  }
}

async function processOneCandidate(
  listenerId: string,
  candidate: HuntCandidate,
): Promise<'added' | 'evaluated' | 'skipped'> {
  const listener = await getListener(listenerId)
  if (!listener) return 'skipped'

  let member =
    (candidate.memberId ? await getMember(candidate.memberId) : null) ??
    (await promoteThenLoad(listenerId, candidate))

  if (!member || member.listenerId !== listenerId) return 'skipped'
  if (member.inMind === true) return 'skipped'
  if (member.isBot) return 'skipped'
  if (
    member.status === 'reached-out' ||
    member.aiMindCategory === 'already-reached' ||
    member.inboxLeadId
  ) {
    return 'skipped'
  }

  const result = await evaluateMemberMind({ member, addToMind: false })
  if (result.skipped) return 'skipped'

  const latest = await getMember(member.id)
  if (!latest) return 'evaluated'

  if (result.aiMindCategory !== 'should-reach') {
    return 'evaluated'
  }

  const canMindOnWhatsApp =
    listener.channel !== 'whatsapp' || isWaSendableHandle(latest.channelUserId)
  if (!canMindOnWhatsApp) return 'evaluated'

  const stamped = nowIso()
  await saveMember({
    ...latest,
    inMind: true,
    mindAddedAt: latest.mindAddedAt ?? stamped,
    aiMindUpdatedAt: stamped,
    needsMindReview: false,
  })
  return 'added'
}

async function promoteThenLoad(
  listenerId: string,
  candidate: HuntCandidate,
) {
  const promoted = await promoteArchiveSpeaker({
    listenerId,
    handle: candidate.handle,
    name: candidate.name,
  })
  if (!promoted.ok) return null
  if (promoted.skipped) return null
  return promoted.member
}

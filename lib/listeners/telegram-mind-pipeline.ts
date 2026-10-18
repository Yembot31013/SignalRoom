import { evaluateLiveGroupSpeaker } from '@/lib/channels/live-member-evaluate'
import { getMessageArchive } from '@/lib/channels/message-archive'
import { startBackgroundHunt } from '@/lib/hunt/background-hunt'
import { getKv } from '@/lib/kv'
import { logger } from '@/lib/logger'
import { getListener, listMembers } from '@/lib/repos'
import { getListenerHuntJob, isActiveHuntStatus } from '@/lib/repos/hunt-job-repo'
import { keys } from '@/lib/repos/keys'
import type { GroupMember, Listener } from '@/lib/schemas'

const SCOPE = 'telegram.mind-pipeline'

/** Archive must have real signal before we spend LLM on a hunt. */
export const TG_AUTO_HUNT_MIN_MESSAGES = 50
/** Do not re-queue auto-hunt more often than this (seconds). */
export const TG_AUTO_HUNT_COOLDOWN_SEC = 30 * 60
/** Max live-eval calls per catch-up drain. */
export const TG_CATCHUP_EVAL_CAP = 5
/** Max needsMindReview drains per listener per pipeline tick. */
export const TG_REVIEW_DRAIN_PER_LISTENER = 5
/** Max listeners drained per hunt-cron tick. */
export const TG_PIPELINE_LISTENERS_PER_TICK = 3

export async function enqueueTelegramMindPipeline(listenerId: string): Promise<void> {
  await getKv().sadd(keys.telegramMindPipelineQueue(), listenerId)
}

export async function dequeueTelegramMindPipeline(listenerId: string): Promise<void> {
  await getKv().srem(keys.telegramMindPipelineQueue(), listenerId)
}

export async function listTelegramMindPipelineQueue(): Promise<string[]> {
  return getKv().smembers(keys.telegramMindPipelineQueue())
}

/**
 * Drain catch-up evals — includes in-Mind cards queued for re-classify
 * (e.g. fleet mislabel heal cleared draft + set needsMindReview).
 */
function isDrainableMindReview(member: GroupMember): boolean {
  return (
    member.needsMindReview === true &&
    !member.isBot &&
    member.status !== 'reached-out' &&
    member.aiMindCategory !== 'already-reached' &&
    !member.inboxLeadId &&
    (member.messagesCount ?? 0) > 0
  )
}

/** Pending Mind cards (not yet outreached). */
function isActiveMindCard(member: GroupMember): boolean {
  return (
    member.inMind === true &&
    member.status !== 'reached-out' &&
    member.aiMindCategory !== 'already-reached' &&
    !member.inboxLeadId
  )
}

async function markAutoHuntCooldown(listenerId: string): Promise<void> {
  await getKv().set(keys.listenerTelegramAutoHuntAt(listenerId), '1', {
    ex: TG_AUTO_HUNT_COOLDOWN_SEC,
  })
}

/**
 * After Telegram archive has enough history, start a background hunt once
 * (cooldown + no duplicate active job). Chat agent is no longer required.
 */
export async function maybeAutoStartTelegramHunt(listener: Listener): Promise<{
  started: boolean
  skipped?: string
  jobId?: string
  candidateCount?: number
}> {
  if (listener.channel !== 'telegram') {
    return { started: false, skipped: 'not_telegram' }
  }
  if (listener.status !== 'active') {
    return { started: false, skipped: 'inactive' }
  }

  const archive = await getMessageArchive(listener.id)
  const messageCount = archive?.messageCount ?? 0
  const archiveReady =
    messageCount >= TG_AUTO_HUNT_MIN_MESSAGES || archive?.backfill.done === true
  if (!archiveReady || messageCount === 0) {
    return { started: false, skipped: 'archive_not_ready' }
  }

  const existing = await getListenerHuntJob(listener.id)
  if (existing && isActiveHuntStatus(existing.status)) {
    return { started: false, skipped: 'hunt_active', jobId: existing.id }
  }

  const members = await listMembers(listener.id)
  // Already-reached cards still sit inMind — they should not block a fresh hunt.
  const activeMindCount = members.filter(isActiveMindCard).length
  const needsReviewCount = members.filter(isDrainableMindReview).length
  const mindCold = activeMindCount === 0

  const onCooldown = await getKv().get(keys.listenerTelegramAutoHuntAt(listener.id))
  // After a completed hunt, cold Mind (no pending cards) may deep-scan again.
  // Still respect cooldown after refused waves so we don't hammer the archive.
  const mayBypassCooldown = mindCold && existing?.status === 'done'
  if (onCooldown !== null && onCooldown !== undefined && !mayBypassCooldown) {
    return { started: false, skipped: 'cooldown', jobId: existing?.id }
  }

  // Skip if Mind already has pending cards and nothing drainable is waiting.
  if (activeMindCount > 0 && needsReviewCount === 0) {
    await markAutoHuntCooldown(listener.id)
    return { started: false, skipped: 'mind_already_warm' }
  }

  const result = await startBackgroundHunt({
    workspaceId: listener.workspaceId,
    listenerId: listener.id,
    reason: mindCold
      ? 'Auto deep hunt — Mind cold, scanning full archive'
      : 'Auto hunt after Telegram archive sync',
    replace: false,
  })

  // Always cool down after an attempt so refused hunts (no keyword hits) do not
  // re-scan the archive on every sync / cron tick.
  await markAutoHuntCooldown(listener.id)

  if (!result.ok) {
    logger.debug(SCOPE, 'auto-hunt did not start', {
      listenerId: listener.id,
      note: result.note,
    })
    return { started: false, skipped: 'hunt_refused', jobId: result.jobId }
  }

  await enqueueTelegramMindPipeline(listener.id)
  logger.info(SCOPE, 'auto-hunt started', {
    listenerId: listener.id,
    jobId: result.jobId,
    candidateCount: result.candidateCount,
    archiveMessageCount: messageCount,
  })
  return {
    started: true,
    jobId: result.jobId,
    candidateCount: result.candidateCount,
  }
}

/** Queue speakers who got brand-new catch-up messages (drained by hunt cron). */
export async function enqueueTelegramCatchupLiveEvals(
  listenerId: string,
  memberIds: string[],
): Promise<void> {
  const unique = [...new Set(memberIds.filter(Boolean))]
  if (unique.length === 0) return
  const key = keys.listenerTelegramPendingLiveEval(listenerId)
  const kv = getKv()
  for (const memberId of unique) {
    await kv.sadd(key, memberId)
  }
  await enqueueTelegramMindPipeline(listenerId)
}

/** Evaluate queued catch-up speakers (WA after() parity, budgeted). */
export async function drainTelegramCatchupLiveEvals(
  listenerId: string,
  options?: { cap?: number },
): Promise<{ ran: number; addedToMind: number; memberIds: string[] }> {
  const cap = options?.cap ?? TG_CATCHUP_EVAL_CAP
  const key = keys.listenerTelegramPendingLiveEval(listenerId)
  const pending = await getKv().smembers(key)
  const unique = pending.slice(0, cap)
  let ran = 0
  let addedToMind = 0
  for (const memberId of unique) {
    const outcome = await evaluateLiveGroupSpeaker(memberId)
    if (outcome.ran) ran += 1
    if (outcome.addedToMind) addedToMind += 1
    await getKv().srem(key, memberId)
  }
  if (unique.length > 0) {
    logger.info(SCOPE, 'catch-up live evals drained', {
      listenerId,
      requested: pending.length,
      ran,
      addedToMind,
    })
  }
  return { ran, addedToMind, memberIds: unique }
}

/**
 * Drain top needsMindReview speakers for one listener (budgeted LLM).
 * Prefer busiest / most recently active speakers with message history.
 */
export async function drainTelegramNeedsMindReview(
  listenerId: string,
  options?: { maxEvals?: number; excludeMemberIds?: string[] },
): Promise<{ evaluated: number; addedToMind: number }> {
  const maxEvals = options?.maxEvals ?? TG_REVIEW_DRAIN_PER_LISTENER
  const exclude = new Set(options?.excludeMemberIds ?? [])
  const listener = await getListener(listenerId)
  if (!listener || listener.channel !== 'telegram' || listener.status !== 'active') {
    return { evaluated: 0, addedToMind: 0 }
  }

  const members = await listMembers(listenerId)
  const targets = [...members]
    .filter((row) => isDrainableMindReview(row) && !exclude.has(row.id))
    .filter((row) => listener.avoidAdmins === false || row.isAdmin !== true)
    .sort((a, b) => {
      const byCount = (b.messagesCount ?? 0) - (a.messagesCount ?? 0)
      if (byCount !== 0) return byCount
      return (b.lastActiveAt ?? '').localeCompare(a.lastActiveAt ?? '')
    })
    .slice(0, maxEvals)

  let evaluated = 0
  let addedToMind = 0
  for (const member of targets) {
    const outcome = await evaluateLiveGroupSpeaker(member.id)
    if (outcome.ran) evaluated += 1
    if (outcome.addedToMind) addedToMind += 1
  }

  return { evaluated, addedToMind }
}

/** Hunt-cron companion: drain pipeline queue + needsMindReview; auto-hunt safety net. */
export async function processTelegramMindPipelineTick(options?: {
  maxListeners?: number
}): Promise<{
  listenersProcessed: number
  huntsStarted: number
  evaluated: number
  addedToMind: number
}> {
  const maxListeners = options?.maxListeners ?? TG_PIPELINE_LISTENERS_PER_TICK
  const queue = await listTelegramMindPipelineQueue()
  const summary = {
    listenersProcessed: 0,
    huntsStarted: 0,
    evaluated: 0,
    addedToMind: 0,
  }

  for (const listenerId of queue.slice(0, maxListeners)) {
    const listener = await getListener(listenerId)
    if (!listener || listener.channel !== 'telegram') {
      await dequeueTelegramMindPipeline(listenerId)
      continue
    }
    if (listener.status !== 'active') {
      await dequeueTelegramMindPipeline(listenerId)
      continue
    }

    const hunt = await maybeAutoStartTelegramHunt(listener)
    if (hunt.started) summary.huntsStarted += 1

    const catchup = await drainTelegramCatchupLiveEvals(listenerId)
    summary.evaluated += catchup.ran
    summary.addedToMind += catchup.addedToMind

    const drain = await drainTelegramNeedsMindReview(listenerId, {
      excludeMemberIds: catchup.memberIds,
    })
    summary.evaluated += drain.evaluated
    summary.addedToMind += drain.addedToMind
    summary.listenersProcessed += 1

    const members = await listMembers(listenerId)
    const stillPendingReview = members.some(isDrainableMindReview)
    const pendingCatchup = await getKv().smembers(
      keys.listenerTelegramPendingLiveEval(listenerId),
    )
    const activeHunt = await getListenerHuntJob(listenerId)
    if (
      !stillPendingReview &&
      pendingCatchup.length === 0 &&
      !(activeHunt && isActiveHuntStatus(activeHunt.status))
    ) {
      await dequeueTelegramMindPipeline(listenerId)
    }
  }

  logger.info(SCOPE, 'pipeline tick complete', summary)
  return summary
}

/**
 * After a productive Telegram sync: enqueue the Mind pipeline and maybe start
 * a keyword hunt. Catch-up member ids are queued for the hunt cron (no LLM here).
 */
export async function afterTelegramSyncMindWork(input: {
  listener: Listener
  archiveMessageCount: number
  messagesIngested: number
  backfillDone: boolean
  liveEvaluateMemberIds?: string[]
}): Promise<void> {
  const { listener } = input
  if (listener.channel !== 'telegram' || listener.status !== 'active') return

  const productive =
    input.messagesIngested > 0 ||
    input.archiveMessageCount >= TG_AUTO_HUNT_MIN_MESSAGES ||
    input.backfillDone
  if (!productive) return

  await enqueueTelegramMindPipeline(listener.id)
  if (input.liveEvaluateMemberIds?.length) {
    await enqueueTelegramCatchupLiveEvals(listener.id, input.liveEvaluateMemberIds)
  }
  await maybeAutoStartTelegramHunt(listener)
}

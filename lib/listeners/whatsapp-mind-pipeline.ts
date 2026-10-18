import { evaluateLiveGroupSpeaker } from '@/lib/channels/live-member-evaluate'
import { resolveWaSendableHandle } from '@/lib/channels/sendable-handle'
import { getMessageArchive } from '@/lib/channels/message-archive'
import { startBackgroundHunt } from '@/lib/hunt/background-hunt'
import { getKv } from '@/lib/kv'
import { logger } from '@/lib/logger'
import { getListener, listMembers, saveMember } from '@/lib/repos'
import { getListenerHuntJob, isActiveHuntStatus } from '@/lib/repos/hunt-job-repo'
import { keys } from '@/lib/repos/keys'
import { nowIso, type GroupMember, type Listener } from '@/lib/schemas'

const SCOPE = 'whatsapp.mind-pipeline'

/** Archive must have real signal before we spend LLM on a hunt. */
export const WA_AUTO_HUNT_MIN_MESSAGES = 40
/** Do not re-queue auto-hunt more often than this (seconds). */
export const WA_AUTO_HUNT_COOLDOWN_SEC = 30 * 60
/** Max needsMindReview drains per listener per pipeline tick. */
export const WA_REVIEW_DRAIN_PER_LISTENER = 5
/** Max listeners drained per hunt-cron tick. */
export const WA_PIPELINE_LISTENERS_PER_TICK = 3

export async function enqueueWhatsAppMindPipeline(listenerId: string): Promise<void> {
  await getKv().sadd(keys.whatsappMindPipelineQueue(), listenerId)
}

export async function dequeueWhatsAppMindPipeline(listenerId: string): Promise<void> {
  await getKv().srem(keys.whatsappMindPipelineQueue(), listenerId)
}

export async function listWhatsAppMindPipelineQueue(): Promise<string[]> {
  return getKv().smembers(keys.whatsappMindPipelineQueue())
}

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

/** Pending Mind cards (not yet outreached). Already-reached must not block hunts. */
function isActiveMindCard(member: GroupMember): boolean {
  return (
    member.inMind === true &&
    member.status !== 'reached-out' &&
    member.aiMindCategory !== 'already-reached' &&
    !member.inboxLeadId
  )
}

async function markAutoHuntCooldown(listenerId: string): Promise<void> {
  await getKv().set(keys.listenerWhatsAppAutoHuntAt(listenerId), '1', {
    ex: WA_AUTO_HUNT_COOLDOWN_SEC,
  })
}

/**
 * After WhatsApp archive has enough history, deep-hunt old messages in the
 * background (same cron path as Telegram). Chat agent is not required.
 */
export async function maybeAutoStartWhatsAppHunt(listener: Listener): Promise<{
  started: boolean
  skipped?: string
  jobId?: string
  candidateCount?: number
}> {
  if (listener.channel !== 'whatsapp') {
    return { started: false, skipped: 'not_whatsapp' }
  }
  if (listener.status !== 'active') {
    return { started: false, skipped: 'inactive' }
  }

  const archive = await getMessageArchive(listener.id)
  const messageCount = archive?.messageCount ?? 0
  const archiveReady =
    messageCount >= WA_AUTO_HUNT_MIN_MESSAGES || archive?.backfill.done === true
  if (!archiveReady || messageCount === 0) {
    return { started: false, skipped: 'archive_not_ready' }
  }

  const existing = await getListenerHuntJob(listener.id)
  if (existing && isActiveHuntStatus(existing.status)) {
    return { started: false, skipped: 'hunt_active', jobId: existing.id }
  }

  const members = await listMembers(listener.id)
  const activeMindCount = members.filter(isActiveMindCard).length
  const needsReviewCount = members.filter(isDrainableMindReview).length
  const mindCold = activeMindCount === 0

  const onCooldown = await getKv().get(keys.listenerWhatsAppAutoHuntAt(listener.id))
  // After a completed hunt, cold Mind (no pending cards) may deep-scan again.
  // Still respect cooldown after refused waves so we don't hammer the archive.
  const mayBypassCooldown = mindCold && existing?.status === 'done'
  if (onCooldown !== null && onCooldown !== undefined && !mayBypassCooldown) {
    return { started: false, skipped: 'cooldown', jobId: existing?.id }
  }

  if (activeMindCount > 0 && needsReviewCount === 0) {
    await markAutoHuntCooldown(listener.id)
    return { started: false, skipped: 'mind_already_warm' }
  }

  const result = await startBackgroundHunt({
    workspaceId: listener.workspaceId,
    listenerId: listener.id,
    reason: 'Auto deep hunt over WhatsApp archive',
    replace: false,
  })

  await markAutoHuntCooldown(listener.id)

  if (!result.ok) {
    logger.debug(SCOPE, 'auto-hunt did not start', {
      listenerId: listener.id,
      note: result.note,
    })
    return { started: false, skipped: 'hunt_refused', jobId: result.jobId }
  }

  await enqueueWhatsAppMindPipeline(listener.id)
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

/** Surface should-reach orphans that were judged but never added to Mind. */
export async function promoteOrphanShouldReach(
  listenerId: string,
): Promise<{ promoted: number }> {
  const listener = await getListener(listenerId)
  if (!listener || listener.channel !== 'whatsapp' || listener.status !== 'active') {
    return { promoted: 0 }
  }
  const members = await listMembers(listenerId)
  let promoted = 0
  const stamped = nowIso()
  for (const member of members) {
    if (member.inMind) continue
    if (member.inboxLeadId || member.status === 'reached-out') continue
    if (member.aiMindCategory !== 'should-reach' && member.status !== 'high-intent') continue
    if (member.isBot) continue
    if (listener.avoidAdmins !== false && member.isAdmin) continue
    const sendable = resolveWaSendableHandle({
      handle: member.channelUserId,
      texts: [member.lastSnippet, ...(member.messages ?? []).map((row) => row.text)],
    })
    if (!sendable) continue
    await saveMember({
      ...member,
      channelUserId: sendable,
      inMind: true,
      mindAddedAt: member.mindAddedAt ?? stamped,
      aiMindUpdatedAt: stamped,
      needsMindReview: false,
    })
    promoted += 1
  }
  if (promoted > 0) {
    logger.info(SCOPE, 'promoted orphan should-reach into Mind', {
      listenerId,
      promoted,
    })
  }
  return { promoted }
}

export async function drainWhatsAppNeedsMindReview(
  listenerId: string,
  options?: { maxEvals?: number },
): Promise<{ evaluated: number; addedToMind: number }> {
  const maxEvals = options?.maxEvals ?? WA_REVIEW_DRAIN_PER_LISTENER
  const listener = await getListener(listenerId)
  if (!listener || listener.channel !== 'whatsapp' || listener.status !== 'active') {
    return { evaluated: 0, addedToMind: 0 }
  }

  await promoteOrphanShouldReach(listenerId)

  const members = await listMembers(listenerId)
  const targets = [...members]
    .filter(isDrainableMindReview)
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

/** Hunt-cron companion for WhatsApp: auto deep-hunt + drain needsMindReview. */
export async function processWhatsAppMindPipelineTick(options?: {
  maxListeners?: number
}): Promise<{
  listenersProcessed: number
  huntsStarted: number
  evaluated: number
  addedToMind: number
}> {
  const maxListeners = options?.maxListeners ?? WA_PIPELINE_LISTENERS_PER_TICK
  const queue = await listWhatsAppMindPipelineQueue()
  const summary = {
    listenersProcessed: 0,
    huntsStarted: 0,
    evaluated: 0,
    addedToMind: 0,
  }

  for (const listenerId of queue.slice(0, maxListeners)) {
    const listener = await getListener(listenerId)
    if (!listener || listener.channel !== 'whatsapp') {
      await dequeueWhatsAppMindPipeline(listenerId)
      continue
    }
    if (listener.status !== 'active') {
      await dequeueWhatsAppMindPipeline(listenerId)
      continue
    }

    const hunt = await maybeAutoStartWhatsAppHunt(listener)
    if (hunt.started) summary.huntsStarted += 1

    const drain = await drainWhatsAppNeedsMindReview(listenerId)
    summary.evaluated += drain.evaluated
    summary.addedToMind += drain.addedToMind
    summary.listenersProcessed += 1

    const members = await listMembers(listenerId)
    const stillPendingReview = members.some(isDrainableMindReview)
    const activeHunt = await getListenerHuntJob(listenerId)
    if (
      !stillPendingReview &&
      !(activeHunt && isActiveHuntStatus(activeHunt.status))
    ) {
      await dequeueWhatsAppMindPipeline(listenerId)
    }
  }

  logger.info(SCOPE, 'pipeline tick complete', summary)
  return summary
}

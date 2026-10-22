import { after } from 'next/server'
import { requireUserId } from '@/lib/auth/session'
import { getArchiveActivityStats } from '@/lib/channels/archive-activity'
import { getMessageArchive } from '@/lib/channels/message-archive'
import { AppError, errorResponse, ok } from '@/lib/errors'
import { enqueueArchiveBackfill } from '@/lib/listeners/archive-backfill-queue'
import { syncListenerChannelRoster } from '@/lib/listeners/sync-channel-roster'
import { resolveTelegramSyncStatus } from '@/lib/listeners/telegram-sync-status'
import { healWhatsAppMindRoster } from '@/lib/channels/wa-mind-heal'
import { getBackgroundHuntStatus } from '@/lib/hunt/background-hunt'
import { healMindMisclassifications } from '@/lib/listeners/heal-mind-reclassify'
import {
  drainTelegramNeedsMindReview,
  enqueueTelegramMindPipeline,
  maybeAutoStartTelegramHunt,
} from '@/lib/listeners/telegram-mind-pipeline'
import {
  drainWhatsAppNeedsMindReview,
  enqueueWhatsAppMindPipeline,
  maybeAutoStartWhatsAppHunt,
} from '@/lib/listeners/whatsapp-mind-pipeline'
import { listLeads, listMembers, requireListener } from '@/lib/repos'
import { leadOwnsThread } from '@/lib/leads/thread-posture'
import { requireCurrentWorkspace } from '@/lib/workspace/current'

type Params = { params: Promise<{ id: string }> }

/** Soft-refresh polls every few seconds — do not re-kick Telegram that often. */
const AUTO_SYNC_MIN_GAP_MS = 90_000

/** Roster + mind feed — never blocks on Telegram sync/archive backfill. */
export async function GET(_request: Request, { params }: Params): Promise<Response> {
  try {
    const userId = await requireUserId()
    const { id } = await params
    const workspace = await requireCurrentWorkspace(userId)
    const listener = await requireListener(id)
    if (listener.workspaceId !== workspace.id) {
      throw new AppError('forbidden', 'Listener is not in this workspace.')
    }
    let members = await listMembers(listener.id)
    if (listener.channel === 'whatsapp') {
      members = await healWhatsAppMindRoster(members)
    }
    if (listener.channel === 'telegram') {
      const beforeById = new Map(members.map((row) => [row.id, row]))
      members = await healMindMisclassifications(listener, members)
      const healed = members.some((row) => {
        const prev = beforeById.get(row.id)
        if (!prev) return false
        return (
          prev.status !== row.status ||
          prev.needsMindReview !== row.needsMindReview ||
          prev.signalRole !== row.signalRole ||
          prev.inMind !== row.inMind
        )
      })
      if (healed) {
        // Kick pipeline + drain a few re-evals soon so Mind actually refreshes
        // (heal alone only clears drafts / flags — drafts rewrite on eval).
        await enqueueTelegramMindPipeline(listener.id)
        after(async () => {
          try {
            await drainTelegramNeedsMindReview(listener.id, { maxEvals: 3 })
          } catch {
            /* pipeline cron will retry */
          }
        })
        members = await listMembers(listener.id)
      }
    }
    members.sort((a, b) => {
      const byCount = (b.messagesCount ?? 0) - (a.messagesCount ?? 0)
      if (byCount !== 0) return byCount
      return a.id.localeCompare(b.id)
    })
    const sync =
      listener.channel === 'telegram' ? await resolveTelegramSyncStatus(listener.id) : null
    // Archive exists for Telegram backfill and WhatsApp live capture alike.
    const archive = await getMessageArchive(listener.id)
    const activity = await getArchiveActivityStats(listener.id, {
      rosterFallback: members.flatMap((member) =>
        (member.messages ?? [])
          .filter((row) => row.direction === 'received')
          .map((row) => ({
            senderId: member.channelUserId,
            sentAt: row.time,
            direction: row.direction,
          })),
      ),
    })

    if (listener.channel === 'telegram' && archive && !archive.backfill.done) {
      await enqueueArchiveBackfill(listener.id)
    }

    const syncAgeMs = sync?.updatedAt
      ? Date.now() - new Date(sync.updatedAt).getTime()
      : Number.POSITIVE_INFINITY
    const mayAutoSync =
      listener.channel === 'telegram' &&
      !sync?.activelyRunning &&
      sync?.state !== 'throttled' &&
      syncAgeMs >= AUTO_SYNC_MIN_GAP_MS &&
      (members.length === 0 || !archive || !archive.backfill.done)

    // One background pass when due — cron + Sync button own the rest. Soft-refresh alone must not spam.
    if (mayAutoSync) {
      after(() => {
        void syncListenerChannelRoster(listener, {
          participantLimit: 80,
        })
      })
    }

    // Slim list payload — full message arrays blow the response at 1k+ speakers.
    const leads = await listLeads(workspace.id)
    const leadById = new Map(leads.map((row) => [row.id, row]))
    const leanMembers = members.map((member) => {
      const linked = member.inboxLeadId ? leadById.get(member.inboxLeadId) : undefined
      const inboxThreadLive = Boolean(linked && leadOwnsThread(linked))
      return {
        ...member,
        messages: [] as typeof member.messages,
        ...(inboxThreadLive ? { inboxThreadLive: true as const } : {}),
      }
    })

    const needsMindReviewCount = members.filter((row) => row.needsMindReview === true).length
    const huntStatus = await getBackgroundHuntStatus(listener.id)
    const huntJob = huntStatus.job
    const huntActive =
      huntJob?.status === 'queued' || huntJob?.status === 'running'

    // Keep Mind moving: deep archive hunt + drain review backlog (TG + WA).
    const activeMindCount = members.filter(
      (row) =>
        row.inMind === true &&
        row.status !== 'reached-out' &&
        row.aiMindCategory !== 'already-reached' &&
        !row.inboxLeadId,
    ).length
    const mindNeedsWork =
      needsMindReviewCount > 0 ||
      activeMindCount === 0 ||
      (!huntActive && (!huntJob || huntJob.status === 'done' || huntJob.status === 'failed'))
    if (listener.status === 'active' && archive && archive.messageCount > 0 && mindNeedsWork) {
      if (listener.channel === 'whatsapp') {
        await enqueueWhatsAppMindPipeline(listener.id)
        after(async () => {
          try {
            await maybeAutoStartWhatsAppHunt(listener)
            await drainWhatsAppNeedsMindReview(listener.id, { maxEvals: 3 })
          } catch {
            /* hunt cron retries */
          }
        })
      } else if (listener.channel === 'telegram') {
        await enqueueTelegramMindPipeline(listener.id)
        after(async () => {
          try {
            await maybeAutoStartTelegramHunt(listener)
            await drainTelegramNeedsMindReview(listener.id, { maxEvals: 3 })
          } catch {
            /* hunt cron retries */
          }
        })
      }
    }

    return ok({
      members: leanMembers,
      total: leanMembers.length,
      groupMemberTotal: archive?.groupMemberTotal ?? null,
      needsMindReviewCount,
      hunt: huntJob
        ? {
            status: huntJob.status,
            active: huntActive,
            evaluated: huntJob.stats.evaluated,
            addedToMind: huntJob.stats.addedToMind,
            candidateCount: huntJob.candidates.length,
            note: huntStatus.note,
            createdAt: huntJob.createdAt,
            updatedAt: huntJob.updatedAt,
          }
        : null,
      archive: archive
        ? {
            messageCount: archive.messageCount,
            senderCount: archive.senderCount,
            // WhatsApp has no Telegram-style cursor backfill — never report incomplete.
            backfillDone:
              listener.channel === 'whatsapp' ? true : archive.backfill.done,
            chunkCount: archive.chunkCount,
          }
        : null,
      activity: activity
        ? {
            timeZone: activity.timeZone,
            today: activity.today,
            messagesToday: activity.messagesToday,
            speakersToday: activity.speakersToday,
            messagesThisWeek: activity.messagesThisWeek,
            speakersThisWeek: activity.speakersThisWeek,
          }
        : null,
      sync: sync
        ? {
            state: sync.state,
            updatedAt: sync.updatedAt,
            /** True only while the Redis lock is held — not “backfill still incomplete”. */
            activelyRunning: sync.activelyRunning,
            warning: sync.warning ?? null,
            redFlag: sync.redFlag === true,
            participantsUpserted: sync.participantsUpserted ?? 0,
            messagesIngested: sync.messagesIngested ?? 0,
          }
        : null,
    })
  } catch (error) {
    return errorResponse(error)
  }
}

import { evaluateMemberMind } from '@/lib/agent/evaluate-member'
import { resolveWaSendableHandle } from '@/lib/channels/sendable-handle'
import { healWhatsAppMindMember } from '@/lib/channels/wa-mind-heal'
import { getKv } from '@/lib/kv'
import { logger } from '@/lib/logger'
import { getListener, getMember, saveMember } from '@/lib/repos'
import { nowIso } from '@/lib/schemas'

const SCOPE = 'webhook.live-evaluate'

/**
 * Re-evaluate a speaker after a live group message (WhatsApp webhook / live TG).
 * Mirrors what a human SDR does when a new post lands: re-read, judge, surface
 * strong fits on Mind. Coalesced per member so burst posts don't fan out LLMs.
 */
export async function evaluateLiveGroupSpeaker(memberId: string): Promise<{
  ran: boolean
  addedToMind: boolean
  skipped?: string
}> {
  const lockKey = `live-eval:${memberId}`
  const locked = await getKv().set(lockKey, '1', { nx: true, ex: 90 })
  if (!locked) {
    return { ran: false, addedToMind: false, skipped: 'locked' }
  }

  try {
    let member = await getMember(memberId)
    if (!member) return { ran: false, addedToMind: false, skipped: 'missing' }

    const clearReviewFlag = async (reason: string) => {
      if (!member?.needsMindReview) return
      member = await saveMember({ ...member, needsMindReview: false })
      logger.debug(SCOPE, 'cleared needsMindReview', { memberId, reason })
    }

    if (member.isBot) {
      await clearReviewFlag('bot')
      return { ran: false, addedToMind: false, skipped: 'bot' }
    }
    if (member.status === 'reached-out' || member.aiMindCategory === 'already-reached') {
      await clearReviewFlag('already_reached')
      return { ran: false, addedToMind: false, skipped: 'already_reached' }
    }
    if (member.inboxLeadId) {
      await clearReviewFlag('inbox_owned')
      return { ran: false, addedToMind: false, skipped: 'inbox_owned' }
    }

    const listener = await getListener(member.listenerId)
    if (!listener || listener.status !== 'active') {
      return { ran: false, addedToMind: false, skipped: 'inactive_listener' }
    }
    if (listener.avoidAdmins !== false && member.isAdmin) {
      await clearReviewFlag('admin')
      return { ran: false, addedToMind: false, skipped: 'admin' }
    }

    if (listener.channel === 'whatsapp') {
      member = await healWhatsAppMindMember(member)
      const sendable = resolveWaSendableHandle({
        handle: member.channelUserId,
        texts: [member.lastSnippet, ...(member.messages ?? []).map((row) => row.text)],
      })
      if (!sendable) {
        if (member.needsMindReview || member.inMind) {
          await saveMember({
            ...member,
            inMind: false,
            needsMindReview: false,
          })
        }
        logger.debug(SCOPE, 'live evaluate skipped — no sendable WA number', {
          memberId,
          listenerId: listener.id,
          handle: member.channelUserId,
        })
        return { ran: false, addedToMind: false, skipped: 'not_sendable' }
      }
      if (sendable !== member.channelUserId) {
        member = await saveMember({ ...member, channelUserId: sendable })
      }
    }

    const wasInMind = member.inMind === true
    const result = await evaluateMemberMind({ member, addToMind: false })
    if (result.skipped) {
      return { ran: true, addedToMind: false, skipped: result.skipReason || 'evaluate_skipped' }
    }

    const latest = await getMember(memberId)
    if (!latest) return { ran: true, addedToMind: false, skipped: 'missing_after' }

    const sendable =
      listener.channel !== 'whatsapp' ||
      Boolean(
        resolveWaSendableHandle({
          handle: latest.channelUserId,
          texts: [latest.lastSnippet, ...(latest.messages ?? []).map((row) => row.text)],
        }),
      )
    const shouldShow =
      sendable &&
      (result.aiMindCategory === 'should-reach' ||
        result.status === 'high-intent' ||
        (result.intentScore ?? 0) >= 70)

    if (shouldShow && !latest.inMind) {
      const stamped = nowIso()
      await saveMember({
        ...latest,
        inMind: true,
        mindAddedAt: latest.mindAddedAt ?? stamped,
        aiMindUpdatedAt: stamped,
        needsMindReview: false,
      })
      logger.info(SCOPE, 'live evaluate added to Mind', {
        memberId,
        listenerId: listener.id,
        intentScore: result.intentScore,
        category: result.aiMindCategory,
      })
      return { ran: true, addedToMind: true }
    }

    if (!sendable && latest.inMind) {
      await saveMember({
        ...latest,
        inMind: false,
        needsMindReview: false,
      })
      return { ran: true, addedToMind: false, skipped: 'not_sendable' }
    }

    if (wasInMind || shouldShow) {
      logger.debug(SCOPE, 'live evaluate refreshed Mind card', {
        memberId,
        listenerId: listener.id,
        category: result.aiMindCategory,
      })
    }

    return { ran: true, addedToMind: false }
  } catch (error) {
    logger.warn(SCOPE, 'live evaluate failed', {
      memberId,
      error: error instanceof Error ? error.message : String(error),
    })
    // Clear the reviewing flag so Mind stops showing “Evaluating”; next inbound retries.
    try {
      const failed = await getMember(memberId)
      if (failed?.needsMindReview) {
        await saveMember({ ...failed, needsMindReview: false })
      }
    } catch {
      /* best-effort */
    }
    return { ran: false, addedToMind: false, skipped: 'error' }
  } finally {
    await getKv().del(lockKey).catch(() => undefined)
  }
}

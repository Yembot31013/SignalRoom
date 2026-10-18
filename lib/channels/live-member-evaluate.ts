import { evaluateMemberMind } from '@/lib/agent/evaluate-member'
import { decideMaterialGroupSignal } from '@/lib/channels/material-group-signal'
import { resolveWaSendableHandle } from '@/lib/channels/sendable-handle'
import { healWhatsAppMindMember } from '@/lib/channels/wa-mind-heal'
import { refreshInboxFromGroupActivity } from '@/lib/channels/refresh-inbox-from-group'
import { getKv } from '@/lib/kv'
import { logger } from '@/lib/logger'
import { getListener, getMember, saveMember } from '@/lib/repos'
import { nowIso, type GroupMember } from '@/lib/schemas'

const SCOPE = 'webhook.live-evaluate'

/**
 * Re-evaluate a speaker after a live group message (WhatsApp webhook / live TG).
 *
 * Decisive, not forced: only rewrite Mind / inbox when the new post is material
 * (new info, mind-change, or useful-later crumb). Chatter is ignored; history
 * still stays on the member for a future reconsideration.
 */
export async function evaluateLiveGroupSpeaker(memberId: string): Promise<{
  ran: boolean
  addedToMind: boolean
  inboxRefreshed?: boolean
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

    const listener = await getListener(member.listenerId)
    if (!listener || listener.status !== 'active') {
      return { ran: false, addedToMind: false, skipped: 'inactive_listener' }
    }
    if (listener.avoidAdmins !== false && member.isAdmin) {
      await clearReviewFlag('admin')
      return { ran: false, addedToMind: false, skipped: 'admin' }
    }

    const alreadyReached =
      member.status === 'reached-out' ||
      member.aiMindCategory === 'already-reached' ||
      Boolean(member.inboxLeadId)

    if (alreadyReached) {
      const inbox = await refreshInboxFromGroupActivity(member)
      await clearReviewFlag(inbox.updated ? 'inbox_refreshed' : 'already_reached')
      return {
        ran: true,
        addedToMind: false,
        inboxRefreshed: inbox.updated,
        skipped: inbox.updated ? undefined : inbox.skipped || 'already_reached',
      }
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

    const latestText =
      member.lastSnippet?.trim() || member.messages.at(-1)?.text?.trim() || ''
    const priorFromHistory =
      member.messages.length >= 2
        ? member.messages[member.messages.length - 2]?.text
        : undefined
    const decision = decideMaterialGroupSignal({
      latestText,
      // Never use lastSnippet as prior — that IS the new post.
      priorSnippet: member.evidenceQuote || priorFromHistory,
      priorEvidence: member.evidenceQuote,
      hasPriorJudgment: hasPriorJudgment(member),
      memberName: member.name,
    })

    if (decision.action === 'ignore') {
      await clearReviewFlag(decision.reason)
      return { ran: false, addedToMind: false, skipped: decision.reason }
    }

    if (decision.action === 'keep') {
      // History already stored on the member — leave Mind draft/thought alone.
      await clearReviewFlag(decision.reason)
      logger.debug(SCOPE, 'kept group crumb for later (no Mind rewrite)', {
        memberId,
        listenerId: listener.id,
        reason: decision.reason,
      })
      return { ran: true, addedToMind: false, skipped: 'kept_for_later' }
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
    const demote =
      result.aiMindCategory === 'excluded' ||
      result.status === 'excluded' ||
      !sendable

    if (demote && latest.inMind) {
      await saveMember({
        ...latest,
        inMind: false,
        needsMindReview: false,
      })
      return { ran: true, addedToMind: false, skipped: sendable ? 'demoted' : 'not_sendable' }
    }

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
        reason: decision.reason,
      })
      return { ran: true, addedToMind: true }
    }

    if (wasInMind || shouldShow) {
      logger.debug(SCOPE, 'live evaluate reconsidered Mind card', {
        memberId,
        listenerId: listener.id,
        category: result.aiMindCategory,
        wasInMind,
        reason: decision.reason,
      })
    }

    return { ran: true, addedToMind: false }
  } catch (error) {
    logger.warn(SCOPE, 'live evaluate failed', {
      memberId,
      error: error instanceof Error ? error.message : String(error),
    })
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

function hasPriorJudgment(member: GroupMember): boolean {
  const thought = member.aiMindThought?.trim() || ''
  const category = member.aiMindCategory
  if (!thought) return false
  if (!category || category === 'passive') return false
  return Boolean(member.aiMindUpdatedAt || member.intentScore != null || member.inMind)
}

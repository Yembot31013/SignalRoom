import { createId } from '@/lib/ids'
import { classifyInboundReply } from '@/lib/inbox/classify-inbound'
import { resolveThreadLabelForClass } from '@/lib/inbox/classify-reply'
import { inboxThreadLabel } from '@/lib/channels/inbox-status'
import { shouldStopOutreach } from '@/lib/inbox/stop-outreach'
import { getKv } from '@/lib/kv'
import { composeReplyDraft } from '@/lib/leads/ensure-reply-draft'
import { logger } from '@/lib/logger'
import { getLead, saveLead } from '@/lib/repos'
import { listWorkspaceSends } from '@/lib/repos/send-repo'
import { cancelScheduledSend } from '@/lib/schedule/cancel-send'
import { cancelPendingQuietFollowUpsForLead } from '@/lib/schedule/cancel-quiet-followups'
import { updateScheduledSend } from '@/lib/schedule/edit-send'
import { classifyReplyUrgency } from '@/lib/schedule/send-urgency'
import { nowIso, type Lead, type ScheduledSend } from '@/lib/schemas'

const SCOPE = 'webhook.refresh-queued-reply'

export type RefreshQueuedReplyResult = {
  acted: boolean
  action: 'none' | 'cancelled' | 'updated' | 'kept' | 'skipped'
  note: string
  sendId?: string
  threadLabel?: string
  quietFollowUpsCancelled?: number
}

/**
 * When a lead replies while a manual reply is still queued: re-read the full
 * thread, adjust the semantic label, and either cancel or rewrite the outbound.
 * Always cancels quiet follow-ups first — those must never keep a 5–6 day ETA
 * after the lead already answered.
 * Called from the inbound webhook path after the new message is stored.
 */
export async function refreshQueuedReplyOnInbound(
  leadId: string,
): Promise<RefreshQueuedReplyResult> {
  const lockKey = `lead-queued-reply-refresh:${leadId}`
  const locked = await getKv().set(lockKey, '1', { nx: true, ex: 90 })
  if (!locked) {
    return { acted: false, action: 'skipped', note: 'Refresh already in progress.' }
  }

  try {
    const seed = await getLead(leadId)
    if (!seed) {
      return { acted: false, action: 'none', note: 'Lead not found.' }
    }

    const quiet = await cancelPendingQuietFollowUpsForLead(seed)
    if (quiet.cancelled > 0) {
      logger.info(SCOPE, 'cancelled quiet follow-up(s) after inbound reply', {
        leadId,
        cancelled: quiet.cancelled,
        sendIds: quiet.sendIds,
      })
    }

    // Re-load — cancelScheduledSend clears autoReply when it kills a follow-up.
    const lead = (await getLead(leadId)) ?? seed

    const pending = await listPendingManualSends(lead)
    if (pending.length === 0 && !lead.autoReply?.draft?.trim()) {
      // Model sets the pill. Keywords are only the fallback inside classifyInboundReply.
      const { labeled, kind } = await labelFromLatest(lead)
      const decline = kind === 'not_interested' || kind === 'wrong_number'
      if (
        labeled.threadLabel !== lead.threadLabel ||
        labeled.flaggedAsHot !== lead.flaggedAsHot ||
        quiet.cancelled > 0 ||
        decline ||
        shouldStopOutreach({ ...lead, threadLabel: labeled.threadLabel })
      ) {
        await saveLead({
          ...lead,
          threadLabel: labeled.threadLabel,
          ...(labeled.flaggedAsHot !== undefined ? { flaggedAsHot: labeled.flaggedAsHot } : {}),
          ...(decline ? { currentDraft: '', autoReply: undefined, flaggedAsHot: false } : {}),
          ...(quiet.cancelled > 0 || decline
            ? {
                notes: [
                  ...lead.notes,
                  {
                    id: createId('note'),
                    author: 'system',
                    text: decline
                      ? `No reply drafted — lead ${kind}. Conversation closed.`
                      : `Quiet follow-up cancelled — lead replied (${quiet.cancelled} queued).`,
                    time: nowIso(),
                  },
                ].slice(-40),
              }
            : {}),
        })
        return {
          acted: true,
          action: quiet.cancelled > 0 || decline ? 'cancelled' : 'kept',
          note: decline
            ? `Label → ${labeled.threadLabel}. No close-out reply will be sent.`
            : quiet.cancelled > 0
              ? `Cancelled ${quiet.cancelled} quiet follow-up(s). Label → ${labeled.threadLabel}.`
              : `Label → ${labeled.threadLabel} (no queued send).`,
          threadLabel: labeled.threadLabel,
          quietFollowUpsCancelled: quiet.cancelled,
        }
      }
      return {
        acted: false,
        action: 'none',
        note: 'No queued reply to refresh.',
        quietFollowUpsCancelled: quiet.cancelled,
      }
    }

    // Re-read after lock — later burst messages may have landed.
    const fresh = (await getLead(leadId)) ?? lead
    const relabeled = await labelFromLatest(fresh)
    const kind = relabeled.kind
    const labeled = relabeled.labeled

    if (kind === 'not_interested' || kind === 'wrong_number') {
      let cancelled = 0
      for (const row of pending) {
        const result = await cancelScheduledSend(
          fresh.workspaceId,
          row.id,
          `Cancelled — lead reply classified as ${kind}`,
        )
        if (result.ok) cancelled += 1
      }
      const afterCancel = (await getLead(leadId)) ?? fresh
      await saveLead({
        ...afterCancel,
        autoReply: undefined,
        currentDraft: '',
        threadLabel: labeled.threadLabel,
        flaggedAsHot: false,
        notes: [
          ...afterCancel.notes,
          {
            id: createId('note'),
            author: 'system',
            text: `Queued reply cancelled after inbound (${kind}). Label → ${labeled.threadLabel}.`,
            time: nowIso(),
          },
        ].slice(-40),
      })
      logger.info(SCOPE, 'cancelled queued reply after inbound disposition', {
        leadId,
        kind,
        cancelled,
        threadLabel: labeled.threadLabel,
      })
      return {
        acted: true,
        action: 'cancelled',
        note: `Cancelled ${cancelled} queued send(s) — ${kind}.`,
        threadLabel: labeled.threadLabel,
        sendId: pending[0]?.id,
      }
    }

    const draft = (await composeReplyDraft(fresh)).trim()
    if (draft.length < 8) {
      const stamped = await stampLabel(fresh, labeled)
      return {
        acted: stamped,
        action: stamped ? 'kept' : 'none',
        note: 'Could not compose a replacement draft — left queue as-is.',
        threadLabel: labeled.threadLabel,
        sendId: pending[0]?.id,
      }
    }

    const currentBody = (
      pending[0]?.body ||
      fresh.autoReply?.draft ||
      fresh.currentDraft ||
      ''
    ).trim()
    const urgency = classifyReplyUrgency({
      ...fresh,
      threadLabel: labeled.threadLabel,
      flaggedAsHot: labeled.flaggedAsHot ?? fresh.flaggedAsHot,
    })

    if (!draftsMeaningfullyDiffer(currentBody, draft)) {
      // Body still fits — maybe only urgency/label need a bump.
      if (pending[0] && (kind === 'hot' || kind === 'interested' || kind === 'out_of_office')) {
        await updateScheduledSend({
          workspaceId: fresh.workspaceId,
          sendId: pending[0].id,
          urgency,
          reason: `Inbound refresh — urgency ${urgency} after ${kind || 'neutral'} reply`,
        })
      }
      await stampLabel(fresh, labeled)
      return {
        acted: true,
        action: 'kept',
        note: 'Queued reply still fits the thread — label/urgency refreshed.',
        threadLabel: labeled.threadLabel,
        sendId: pending[0]?.id,
      }
    }

    const primary = pending[0]
    if (primary) {
      const updated = await updateScheduledSend({
        workspaceId: fresh.workspaceId,
        sendId: primary.id,
        body: draft,
        urgency,
        reason: 'Inbound refresh — rewritten from full thread after new lead messages',
      })
      // Extra pending rows (shouldn't happen often) — block as replaced.
      for (const row of pending.slice(1)) {
        await cancelScheduledSend(
          fresh.workspaceId,
          row.id,
          'Replaced by inbound-refreshed reply',
        )
      }
      const after = (await getLead(leadId)) ?? fresh
      await saveLead({
        ...after,
        threadLabel: labeled.threadLabel,
        ...(labeled.flaggedAsHot !== undefined ? { flaggedAsHot: labeled.flaggedAsHot } : {}),
        notes: [
          ...after.notes,
          {
            id: createId('note'),
            author: 'system',
            text: `Queued reply rewritten after inbound (${kind}). Label → ${labeled.threadLabel}.`,
            time: nowIso(),
          },
        ].slice(-40),
      })
      logger.info(SCOPE, 'rewrote queued reply after inbound', {
        leadId,
        sendId: primary.id,
        kind,
        threadLabel: labeled.threadLabel,
        updated: updated.ok,
      })
      return {
        acted: true,
        action: 'updated',
        note: updated.note,
        sendId: primary.id,
        threadLabel: labeled.threadLabel,
      }
    }

    // autoReply present but send row missing — restamp draft + label.
    await saveLead({
      ...fresh,
      currentDraft: draft,
      autoReply: fresh.autoReply
        ? { scheduledAt: fresh.autoReply.scheduledAt, draft }
        : undefined,
      threadLabel: labeled.threadLabel,
      ...(labeled.flaggedAsHot !== undefined ? { flaggedAsHot: labeled.flaggedAsHot } : {}),
      notes: [
        ...fresh.notes,
        {
          id: createId('note'),
          author: 'system',
          text: `Reply draft refreshed after inbound (${kind}). Label → ${labeled.threadLabel}.`,
          time: nowIso(),
        },
      ].slice(-40),
    })
    return {
      acted: true,
      action: 'updated',
      note: 'Refreshed autoReply draft from full thread.',
      threadLabel: labeled.threadLabel,
    }
  } finally {
    await getKv().del(lockKey).catch(() => undefined)
  }
}

async function listPendingManualSends(lead: Lead): Promise<ScheduledSend[]> {
  const sends = await listWorkspaceSends(lead.workspaceId)
  return sends.filter(
    (row) =>
      row.leadId === lead.id &&
      row.purpose === 'manual' &&
      (row.status === 'queued' || row.status === 'deferred' || row.status === 'sending'),
  )
}

function latestLeadText(lead: Lead): string {
  const leadMsgs = lead.messages.filter(
    (item) => item.sender === 'lead' && item.text.trim() && !item.deletedAt,
  )
  return leadMsgs.at(-1)?.text.trim() || lead.preview || ''
}

function recentThreadExcerpt(lead: Lead): string {
  return lead.messages
    .filter((item) => !item.deletedAt && item.sender !== 'note' && item.sender !== 'system' && item.text.trim())
    .slice(-8)
    .map((item) => `${item.sender}: ${item.text.trim()}`)
    .join('\n')
}

async function labelFromLatest(lead: Lead): Promise<{
  kind: Awaited<ReturnType<typeof classifyInboundReply>>
  labeled: { threadLabel: Lead['threadLabel']; flaggedAsHot?: boolean }
}> {
  const replyText = latestLeadText(lead)
  const kind = await classifyInboundReply({
    replyText,
    recentThread: recentThreadExcerpt(lead),
  })
  return {
    kind,
    labeled: resolveThreadLabelForClass({
      previousLabel: lead.threadLabel,
      fallbackLabel: inboxThreadLabel(lead.inboxStatus),
      kind,
    }),
  }
}

async function stampLabel(
  lead: Lead,
  labeled: { threadLabel: Lead['threadLabel']; flaggedAsHot?: boolean },
): Promise<boolean> {
  if (
    labeled.threadLabel === lead.threadLabel &&
    (labeled.flaggedAsHot === undefined || labeled.flaggedAsHot === lead.flaggedAsHot)
  ) {
    return false
  }
  await saveLead({
    ...lead,
    threadLabel: labeled.threadLabel,
    ...(labeled.flaggedAsHot !== undefined ? { flaggedAsHot: labeled.flaggedAsHot } : {}),
  })
  return true
}

/** Ignore trivial whitespace/punctuation-only diffs when deciding to rewrite. */
export function draftsMeaningfullyDiffer(a: string, b: string): boolean {
  const norm = (value: string) =>
    value
      .toLowerCase()
      .replace(/https?:\/\/\S+/g, ' ')
      .replace(/[^a-z0-9\s]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
  const left = norm(a)
  const right = norm(b)
  if (!left || !right) return left !== right
  if (left === right) return false
  // Very short overlap → treat as different.
  if (left.length < 24 || right.length < 24) return true
  const shorter = left.length <= right.length ? left : right
  const longer = left.length <= right.length ? right : left
  if (longer.includes(shorter) && shorter.length / longer.length > 0.85) return false
  return true
}

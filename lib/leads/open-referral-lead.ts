import { createId } from '@/lib/ids'
import { resolveContact } from '@/lib/leads/resolve-contact'
import { getLead, getListener, saveLead } from '@/lib/repos'
import { nowIso, type Lead, type ThreadMessage } from '@/lib/schemas'

export type OpenReferralLeadInput = {
  workspaceId: string
  listenerId: string
  /** Lead who shared the contact (thank / badge lands here). */
  referrerLeadId: string
  phoneOrText: string
  contactName?: string
  draft: string
  outreachDirection: string
  reason: string
}

export type OpenReferralLeadResult = {
  ok: boolean
  created: boolean
  leadId?: string
  handle?: string
  status?: string
  note: string
}

/**
 * Open a pending inbox thread from a shared contact/number.
 * Dedupes against existing leads + outbound schedule; always leaves a system badge on the referrer.
 */
export async function openReferralLead(
  input: OpenReferralLeadInput,
): Promise<OpenReferralLeadResult> {
  const referrer = await getLead(input.referrerLeadId)
  if (!referrer || referrer.workspaceId !== input.workspaceId) {
    return { ok: false, created: false, note: 'Referrer lead not found in this workspace.' }
  }
  if (referrer.listenerId !== input.listenerId) {
    return { ok: false, created: false, note: 'Referrer lead belongs to a different listener.' }
  }

  const listener = await getListener(input.listenerId)
  if (!listener || listener.workspaceId !== input.workspaceId) {
    return { ok: false, created: false, note: 'Listener missing.' }
  }

  const draft = input.draft.trim()
  const outreachDirection = input.outreachDirection.trim()
  const reason = input.reason.trim() || 'Shared contact from warm thread'
  if (draft.length < 8) {
    return { ok: false, created: false, note: 'Draft too short for a referral first DM.' }
  }
  if (outreachDirection.length < 8) {
    return { ok: false, created: false, note: 'outreachDirection too short.' }
  }

  const resolution = await resolveContact({
    workspaceId: input.workspaceId,
    listenerId: input.listenerId,
    phoneOrText: input.phoneOrText,
  })
  if (!resolution.handle) {
    return { ok: false, created: false, note: resolution.note }
  }

  const stamped = nowIso()
  const contactName =
    input.contactName?.trim() ||
    resolution.leadName ||
    resolution.handle

  if (resolution.leadId) {
    const existing = await getLead(resolution.leadId)
    if (existing) {
      await saveLead({
        ...existing,
        currentDraft: draft,
        outreachDirection,
        timestamp: stamped,
        reasons: Array.from(
          new Set([
            `Referral refresh from ${referrer.name}`,
            reason,
            ...existing.reasons,
          ]),
        ).slice(0, 8),
        notes: [
          ...existing.notes,
          {
            id: createId('note'),
            author: 'Listener',
            text: `Referral touch from ${referrer.name}: ${reason}`,
            time: stamped,
          },
        ].slice(-40),
      })
    }
    await appendSystemBadge({
      lead: referrer,
      text: `Already know ${contactName} · ${statusLabel(resolution.status)}`,
      systemKind: 'referral_existing',
      relatedLeadId: resolution.leadId,
      relatedLeadName: contactName,
      time: stamped,
    })
    return {
      ok: true,
      created: false,
      leadId: resolution.leadId,
      handle: resolution.handle,
      status: resolution.status,
      note: `${resolution.note} Left a badge on the referrer thread. Draft refreshed on the existing lead.`,
    }
  }

  if (resolution.status === 'scheduled' || resolution.status === 'already_sent') {
    await appendSystemBadge({
      lead: referrer,
      text: `${contactName} already on radar · ${statusLabel(resolution.status)}`,
      systemKind: 'referral_existing',
      relatedLeadName: contactName,
      time: stamped,
    })
    return {
      ok: true,
      created: false,
      handle: resolution.handle,
      status: resolution.status,
      note: `${resolution.note} Left a badge on the referrer — no new thread.`,
    }
  }

  const leadId = createId('lead')
  const referralLead: Lead = {
    id: leadId,
    workspaceId: input.workspaceId,
    listenerId: input.listenerId,
    name: contactName,
    role: '',
    company: '',
    bio: '',
    source: `Referral via ${referrer.name}`,
    listenerName: listener.name,
    channel: listener.channel,
    phone: resolution.handle,
    handle: resolution.handle,
    inboxStatus: 'needs-reply',
    threadLabel: 'Needs reply',
    flaggedAsHot: false,
    preview: draft.slice(0, 180),
    timestamp: stamped,
    unread: false,
    starred: false,
    intentScore: 55,
    dealEstimate: '',
    signalQuote: '',
    signalContext: outreachDirection,
    reasons: [
      `Referred by ${referrer.name}`,
      reason,
      referrer.company ? `Referrer company: ${referrer.company}` : '',
    ].filter(Boolean),
    currentDraft: draft,
    outreachDirection,
    leadApproval: 'pending',
    messages: [
      {
        id: createId('msg'),
        sender: 'system',
        text: `Referred by ${referrer.name}`,
        time: stamped,
        systemKind: 'referral_opened',
        relatedLeadId: referrer.id,
        relatedLeadName: referrer.name,
      },
    ],
    notes: [
      {
        id: createId('note'),
        author: 'Listener',
        text: [
          `Referred by ${referrer.name} (${referrer.handle || referrer.phone})`,
          outreachDirection ? `Angle: ${outreachDirection}` : null,
          reason ? `Why: ${reason}` : null,
        ]
          .filter(Boolean)
          .join('\n'),
        time: stamped,
      },
    ],
  }

  await saveLead(referralLead)
  await appendSystemBadge({
    lead: referrer,
    text: `Opened referral thread · ${contactName}`,
    systemKind: 'referral_opened',
    relatedLeadId: leadId,
    relatedLeadName: contactName,
    time: stamped,
  })

  return {
    ok: true,
    created: true,
    leadId,
    handle: resolution.handle,
    status: 'unknown',
    note: `Pending referral lead created for ${contactName} (${resolution.handle}). Operator must approve before send. Thank the referrer in-thread.`,
  }
}

async function appendSystemBadge(input: {
  lead: Lead
  text: string
  systemKind: NonNullable<ThreadMessage['systemKind']>
  relatedLeadId?: string
  relatedLeadName?: string
  time: string
}): Promise<Lead> {
  const badge: ThreadMessage = {
    id: createId('msg'),
    sender: 'system',
    text: input.text,
    time: input.time,
    systemKind: input.systemKind,
    ...(input.relatedLeadId ? { relatedLeadId: input.relatedLeadId } : {}),
    ...(input.relatedLeadName ? { relatedLeadName: input.relatedLeadName } : {}),
  }
  return saveLead({
    ...input.lead,
    messages: [...input.lead.messages, badge].slice(-80),
  })
}

function statusLabel(status: string): string {
  if (status === 'scheduled') return 'already on schedule'
  if (status === 'already_sent') return 'message already sent'
  if (status === 'existing_lead') return 'existing inbox thread'
  return status
}

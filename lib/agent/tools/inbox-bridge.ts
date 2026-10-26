import { z } from 'zod'
import { lintOutreachDraft } from '@/lib/agent/safety-lint'
import { videoAlreadyOnThread } from '@/lib/inbox/attach-pitch-reply'
import { readConversation } from '@/lib/inbox/conversation-progress'
import { getLead, getListener, listLeads, saveLead } from '@/lib/repos'
import { listWorkspaceSends } from '@/lib/repos/send-repo'
import { nowIso } from '@/lib/schemas'
import { defineTool } from './types'
import type { AgentToolContext } from './context'

function deliveryState(lead: {
  messages: Array<{ sender: string }>
  autoReply?: { scheduledAt: string; draft: string }
  leadApproval?: string
}): {
  deliveryState: 'pending_approval' | 'scheduled' | 'delivered' | 'empty'
  scheduledAt?: string
  messageCount: number
} {
  const messageCount = lead.messages.length
  const hasOutbound = lead.messages.some(
    (row) => row.sender === 'agent' || row.sender === 'me',
  )
  if (hasOutbound) {
    return { deliveryState: 'delivered', messageCount }
  }
  if (lead.autoReply?.scheduledAt) {
    return {
      deliveryState: 'scheduled',
      scheduledAt: lead.autoReply.scheduledAt,
      messageCount,
    }
  }
  if ((lead.leadApproval ?? 'pending') === 'pending') {
    return { deliveryState: 'pending_approval', messageCount }
  }
  return { deliveryState: 'empty', messageCount }
}

export function createListListenerInboxTool(ctx: AgentToolContext) {
  return defineTool({
    name: 'listListenerInbox',
    label: 'Listener inbox',
    description:
      'List inbox threads created from this listener (sent / got-reply / needs-reply). Inbox "sent" often means approved/queued for the send window — check deliveryState and scheduledAt before claiming a DM went out. For the outbound queue itself use listScheduledSends.',
    inputSchema: z.object({
      status: z.enum(['all', 'sent', 'got-reply', 'needs-reply']).optional(),
      limit: z.number().int().min(1).max(40).optional(),
    }),
    outputSchema: z.object({
      total: z.number(),
      threads: z.array(
        z.object({
          leadId: z.string(),
          name: z.string(),
          inboxStatus: z.string(),
          leadApproval: z.string(),
          deliveryState: z.string(),
          scheduledAt: z.string().optional(),
          messageCount: z.number(),
          pendingSendStatus: z.string().optional(),
          preview: z.string(),
          outreachDirection: z.string().optional(),
          strategyNotes: z.string().optional(),
        }),
      ),
    }),
    ui: {
      label: 'Checking listener inbox',
      summary: () => 'Listener inbox',
    },
    execute: async ({ status, limit }) => {
      const listener = await getListener(ctx.listenerId)
      if (!listener) return { total: 0, threads: [] }
      const [allLeads, sends] = await Promise.all([
        listLeads(ctx.workspaceId),
        listWorkspaceSends(ctx.workspaceId),
      ])
      const all = allLeads.filter((lead) => lead.listenerId === ctx.listenerId)
      const filtered =
        !status || status === 'all'
          ? all
          : all.filter((lead) => (lead.inboxStatus ?? 'needs-reply') === status)
      const slice = filtered.slice(0, limit ?? 20)
      return {
        total: filtered.length,
        threads: slice.map((lead) => {
          const delivery = deliveryState(lead)
          const pendingSend = sends.find(
            (row) =>
              row.leadId === lead.id &&
              (row.status === 'queued' ||
                row.status === 'deferred' ||
                row.status === 'sending'),
          )
          return {
            leadId: lead.id,
            name: lead.name,
            inboxStatus: lead.inboxStatus,
            leadApproval: lead.leadApproval ?? 'pending',
            deliveryState: delivery.deliveryState,
            ...(delivery.scheduledAt ? { scheduledAt: delivery.scheduledAt } : {}),
            messageCount: delivery.messageCount,
            ...(pendingSend ? { pendingSendStatus: pendingSend.status } : {}),
            preview: lead.preview,
            ...(lead.outreachDirection ? { outreachDirection: lead.outreachDirection } : {}),
            ...(lead.strategyNotes ? { strategyNotes: lead.strategyNotes } : {}),
          }
        }),
      }
    },
  })
}

export function createGetInboxThreadTool(ctx: AgentToolContext) {
  return defineTool({
    name: 'getInboxThread',
    label: 'Inbox thread',
    description:
      'Load one inbox thread that belongs to this listener (messages + strategy + schedule). deliveryState scheduled means the first DM is queued for the window, not delivered yet. conversation=identity means answer as a representative, never as an AI. conversation=stalled means the chat is circling — close once and stop.',
    inputSchema: z.object({
      leadId: z.string().min(1),
      reason: z.string().min(1),
    }),
    outputSchema: z.object({
      found: z.boolean(),
      note: z.string(),
      thread: z
        .object({
          leadId: z.string(),
          name: z.string(),
          inboxStatus: z.string(),
          leadApproval: z.string(),
          deliveryState: z.string(),
          scheduledAt: z.string().optional(),
          currentDraft: z.string(),
          conversation: z.enum(['open', 'identity', 'stalled']),
          videoDelivered: z.boolean(),
          outreachDirection: z.string().optional(),
          strategyNotes: z.string().optional(),
          internalNotes: z
            .array(
              z.object({
                author: z.string(),
                text: z.string(),
                time: z.string(),
              }),
            )
            .optional(),
          messages: z.array(
            z.object({
              sender: z.string(),
              text: z.string(),
              time: z.string(),
            }),
          ),
        })
        .optional(),
    }),
    ui: {
      label: 'Loading inbox thread',
      summary: () => 'Inbox thread',
    },
    execute: async ({ leadId, reason }) => {
      const lead = await getLead(leadId)
      if (!lead || lead.listenerId !== ctx.listenerId) {
        return { found: false, note: `Thread not on this listener (${reason}).` }
      }
      const delivery = deliveryState(lead)
      const read = readConversation(lead.messages)
      const videoDelivered = videoAlreadyOnThread(lead)
      const internalNotes = lead.notes.slice(-12).map((row) => ({
        author: row.author,
        text: row.text.slice(0, 500),
        time: row.time,
      }))
      const progressNote =
        read.kind === 'identity'
          ? ' They asked who this is. Answer as a representative. Do not say you are an AI.'
          :         read.kind === 'stalled'
            ? ' This chat is circling with no new information. Close once and stop.'
            : videoDelivered
              ? ' The pitch video is already sent. Answer them and offer a booking session. Do not send another video.'
              : ''
      return {
        found: true,
        note:
          (delivery.deliveryState === 'scheduled'
            ? `Loaded for: ${reason}. First DM is scheduled for ${delivery.scheduledAt}, not delivered yet.`
            : `Loaded for: ${reason}`) + progressNote,
        thread: {
          leadId: lead.id,
          name: lead.name,
          inboxStatus: lead.inboxStatus,
          leadApproval: lead.leadApproval ?? 'pending',
          deliveryState: delivery.deliveryState,
          ...(delivery.scheduledAt ? { scheduledAt: delivery.scheduledAt } : {}),
          currentDraft: lead.currentDraft,
          conversation: read.kind,
          videoDelivered,
          ...(lead.outreachDirection ? { outreachDirection: lead.outreachDirection } : {}),
          ...(lead.strategyNotes ? { strategyNotes: lead.strategyNotes } : {}),
          ...(internalNotes.length > 0 ? { internalNotes } : {}),
          messages: lead.messages.slice(-40).map((row) => ({
            sender: row.sender,
            text: row.deletedAt ? `[deleted on WhatsApp] ${row.text}` : row.text,
            time: row.time,
            ...(row.deletedAt ? { deleted: true } : {}),
          })),
        },
      }
    },
  })
}

export function createSetThreadStrategyTool(ctx: AgentToolContext) {
  return defineTool({
    name: 'setThreadStrategy',
    label: 'Set thread strategy',
    description:
      'Push durable strategy/context for inbox reply drafts on a thread (angle, quiet follow-up after days, when to offer booking). Optional draftSuggestion must sound like natural WhatsApp/Telegram — not email. Does not send.',
    inputSchema: z.object({
      leadId: z.string().min(1),
      strategy: z.string().min(8).max(1200),
      draftSuggestion: z.string().max(1200).optional(),
      reason: z.string().min(1),
    }),
    outputSchema: z.object({
      ok: z.boolean(),
      leadId: z.string(),
      note: z.string(),
    }),
    ui: {
      label: 'Updating thread strategy',
      summary: () => 'Thread strategy',
    },
    execute: async ({ leadId, strategy, draftSuggestion, reason }) => {
      const lead = await getLead(leadId)
      if (!lead || lead.listenerId !== ctx.listenerId) {
        return { ok: false, leadId, note: 'Thread not on this listener.' }
      }
      if (draftSuggestion?.trim()) {
        const lint = lintOutreachDraft(draftSuggestion, 'direct', { maxLength: 450 })
        if (!lint.ok) {
          return {
            ok: false,
            leadId,
            note: `Draft suggestion blocked: ${lint.flags.map((f) => f.reason).join('; ')}`,
          }
        }
      }
      const stamp = nowIso()
      const prior = lead.strategyNotes?.trim()
      const nextNotes = prior
        ? `${prior}\n\n[${stamp}] ${strategy}`
        : `[${stamp}] ${strategy}`
      await saveLead({
        ...lead,
        strategyNotes: nextNotes.slice(0, 4000),
        ...(draftSuggestion
          ? {
              currentDraft: draftSuggestion,
              notes: [
                ...lead.notes,
                {
                  id: `note_${Date.now()}`,
                  author: 'listener-agent',
                  text: `Draft suggestion (${reason}): ${draftSuggestion.slice(0, 400)}`,
                  time: stamp,
                },
              ].slice(-40),
            }
          : {
              notes: [
                ...lead.notes,
                {
                  id: `note_${Date.now()}`,
                  author: 'listener-agent',
                  text: `Strategy update (${reason}): ${strategy.slice(0, 400)}`,
                  time: stamp,
                },
              ].slice(-40),
            }),
      })
      return {
        ok: true,
        leadId,
        note: draftSuggestion
          ? 'Strategy saved; draft suggestion stored for approval — not sent.'
          : 'Strategy saved for inbox reply drafts.',
      }
    },
  })
}

import { z } from 'zod'
import { getLead, getListener, listLeads, saveLead } from '@/lib/repos'
import { nowIso } from '@/lib/schemas'
import { defineTool } from './types'
import type { AgentToolContext } from './context'

export function createListListenerInboxTool(ctx: AgentToolContext) {
  return defineTool({
    name: 'listListenerInbox',
    label: 'Listener inbox',
    description:
      'List inbox threads created from this listener (sent / got-reply / needs-reply). Use for reports without leaving listen mode.',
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
      const all = (await listLeads(ctx.workspaceId)).filter(
        (lead) => lead.listenerId === ctx.listenerId,
      )
      const filtered =
        !status || status === 'all'
          ? all
          : all.filter((lead) => (lead.inboxStatus ?? 'needs-reply') === status)
      const slice = filtered.slice(0, limit ?? 20)
      return {
        total: filtered.length,
        threads: slice.map((lead) => ({
          leadId: lead.id,
          name: lead.name,
          inboxStatus: lead.inboxStatus,
          leadApproval: lead.leadApproval ?? 'pending',
          preview: lead.preview,
          ...(lead.outreachDirection ? { outreachDirection: lead.outreachDirection } : {}),
          ...(lead.strategyNotes ? { strategyNotes: lead.strategyNotes } : {}),
        })),
      }
    },
  })
}

export function createGetInboxThreadTool(ctx: AgentToolContext) {
  return defineTool({
    name: 'getInboxThread',
    label: 'Inbox thread',
    description: 'Load one inbox thread that belongs to this listener (messages + strategy).',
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
          currentDraft: z.string(),
          outreachDirection: z.string().optional(),
          strategyNotes: z.string().optional(),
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
      return {
        found: true,
        note: `Loaded for: ${reason}`,
        thread: {
          leadId: lead.id,
          name: lead.name,
          inboxStatus: lead.inboxStatus,
          leadApproval: lead.leadApproval ?? 'pending',
          currentDraft: lead.currentDraft,
          ...(lead.outreachDirection ? { outreachDirection: lead.outreachDirection } : {}),
          ...(lead.strategyNotes ? { strategyNotes: lead.strategyNotes } : {}),
          messages: lead.messages.slice(-40).map((row) => ({
            sender: row.sender,
            text: row.text,
            time: row.time,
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
      'Push durable strategy/context to the inbox agent for a thread (angle, quiet follow-up after days, when to offer booking). Optional draftSuggestion must sound like natural WhatsApp/Telegram — not email. Does not send.',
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
          : 'Strategy saved for the inbox agent.',
      }
    },
  })
}

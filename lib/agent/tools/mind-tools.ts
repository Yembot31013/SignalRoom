import { z } from 'zod'
import { evaluateMemberMind } from '@/lib/agent/evaluate-member'
import { lintOutreachDraft } from '@/lib/agent/safety-lint'
import { isWaSendableHandle } from '@/lib/channels/sendable-handle'
import { getListener, getMember, listMembers, saveMember } from '@/lib/repos'
import { nowIso } from '@/lib/schemas'
import { defineTool } from './types'
import type { AgentToolContext } from './context'

const evaluateOneSchema = z.object({
  memberId: z.string().min(1),
  addToMind: z.boolean().optional().describe('If true, also show on AI Mind tab.'),
  force: z.boolean().optional(),
})

export function createEvaluateMemberTool(ctx: AgentToolContext) {
  return defineTool({
    name: 'evaluateMember',
    label: 'Evaluate member',
    description:
      'Holistically judge one member from their stored history + listener brief. Does not add to Mind unless addToMind=true.',
    inputSchema: evaluateOneSchema,
    outputSchema: z.object({
      memberId: z.string(),
      skipped: z.boolean().optional(),
      skipReason: z.string().optional(),
      status: z.string(),
      aiMindCategory: z.string(),
      aiMindThought: z.string(),
      intentScore: z.number(),
      inMind: z.boolean().optional(),
      proposedDraft: z.string().optional(),
      outreachDirection: z.string().optional(),
    }),
    ui: {
      label: 'Evaluating member',
      summary: (input) => {
        const parsed = evaluateOneSchema.safeParse(input)
        return parsed.success ? `Evaluate ${parsed.data.memberId}` : 'Evaluating'
      },
    },
    execute: async ({ memberId, addToMind, force }) => {
      const member = await getMember(memberId)
      if (!member || member.listenerId !== ctx.listenerId) {
        return {
          memberId,
          skipped: true,
          skipReason: 'not_found',
          status: 'passive',
          aiMindCategory: 'passive',
          aiMindThought: '',
          intentScore: 0,
        }
      }
      const result = await evaluateMemberMind({ member, addToMind, force })
      const latest = await getMember(memberId)
      return {
        memberId: result.memberId,
        skipped: result.skipped,
        skipReason: result.skipReason,
        status: result.status,
        aiMindCategory: result.aiMindCategory,
        aiMindThought: result.aiMindThought,
        intentScore: result.intentScore,
        inMind: latest?.inMind === true,
        ...(result.proposedDraft ? { proposedDraft: result.proposedDraft } : {}),
        ...(result.outreachDirection ? { outreachDirection: result.outreachDirection } : {}),
      }
    },
  })
}

const evaluateManySchema = z.object({
  memberIds: z.array(z.string()).max(15).optional(),
  mode: z
    .enum(['ids', 'recent_speakers', 'needs_review', 'unevaluated_with_messages'])
    .optional(),
  addToMind: z.boolean().optional(),
  limit: z.number().int().min(1).max(15).optional(),
})

export function createEvaluateMembersTool(ctx: AgentToolContext) {
  return defineTool({
    name: 'evaluateMembers',
    label: 'Evaluate members',
    description:
      'Bulk-evaluate members in ONE call (ids, recent speakers, needs_review, or unevaluated_with_messages). Cap 15. Prefer this over many parallel evaluateMember calls.',
    inputSchema: evaluateManySchema,
    outputSchema: z.object({
      evaluated: z.number(),
      skipped: z.number(),
      results: z.array(
        z.object({
          memberId: z.string(),
          name: z.string().optional(),
          skipped: z.boolean().optional(),
          status: z.string(),
          aiMindThought: z.string(),
          inMind: z.boolean().optional(),
        }),
      ),
    }),
    ui: {
      label: 'Evaluating several members',
      summary: (input) => {
        const parsed = evaluateManySchema.safeParse(input)
        if (!parsed.success) return 'Bulk evaluate'
        return `Bulk evaluate · ${parsed.data.mode ?? 'ids'}`
      },
    },
    execute: async (input) => {
      const limit = input.limit ?? 10
      const roster = await listMembers(ctx.listenerId)
      let targets = roster
      const mode = input.mode ?? (input.memberIds?.length ? 'ids' : 'needs_review')
      if (mode === 'ids') {
        const set = new Set(input.memberIds ?? [])
        targets = roster.filter((row) => set.has(row.id))
      } else if (mode === 'recent_speakers') {
        targets = [...roster]
          .filter((row) => (row.messagesCount ?? 0) > 0)
          .sort((a, b) => (b.lastActiveAt ?? '').localeCompare(a.lastActiveAt ?? ''))
      } else if (mode === 'needs_review') {
        targets = roster.filter((row) => row.needsMindReview === true)
      } else {
        targets = roster.filter(
          (row) =>
            (row.messagesCount ?? 0) > 0 &&
            !row.aiMindUpdatedAt &&
            row.status !== 'reached-out',
        )
      }
      const slice = targets.slice(0, limit)
      const results = []
      let skipped = 0
      for (const member of slice) {
        const result = await evaluateMemberMind({
          member,
          addToMind: input.addToMind,
        })
        if (result.skipped) skipped += 1
        const latest = await getMember(member.id)
        results.push({
          memberId: member.id,
          name: member.name,
          skipped: result.skipped,
          status: result.status,
          aiMindThought: result.aiMindThought,
          inMind: latest?.inMind === true,
        })
      }
      return { evaluated: results.length - skipped, skipped, results }
    },
  })
}

const mindToggleSchema = z.object({
  memberId: z.string().min(1),
  reason: z.string().min(1),
})

export function createAddToMindTool(ctx: AgentToolContext) {
  return defineTool({
    name: 'addToMind',
    label: 'Add to Mind',
    description:
      'Commit a member to the AI Mind & Insights tab so the operator can see the thought/draft. Call after evaluate when worth showing.',
    inputSchema: mindToggleSchema,
    outputSchema: z.object({
      ok: z.boolean(),
      memberId: z.string(),
      inMind: z.boolean(),
      note: z.string(),
    }),
    ui: {
      label: 'Adding to Mind',
      summary: (input) => {
        const parsed = mindToggleSchema.safeParse(input)
        return parsed.success ? `Mind + ${parsed.data.memberId}` : 'Add to Mind'
      },
    },
    execute: async ({ memberId, reason }) => {
      const member = await getMember(memberId)
      if (!member || member.listenerId !== ctx.listenerId) {
        return { ok: false, memberId, inMind: false, note: 'Member not found.' }
      }
      const listener = await getListener(ctx.listenerId)
      if (
        listener?.channel === 'whatsapp' &&
        !isWaSendableHandle(member.channelUserId)
      ) {
        return {
          ok: false,
          memberId,
          inMind: false,
          note: `Skipped Mind — “${member.channelUserId}” has no WhatsApp phone to DM. Find the real number first.`,
        }
      }
      const stamped = nowIso()
      await saveMember({
        ...member,
        inMind: true,
        mindAddedAt: member.mindAddedAt ?? stamped,
        aiMindUpdatedAt: member.aiMindUpdatedAt ?? stamped,
        needsMindReview: false,
        aiMindThought:
          member.aiMindThought.trim() ||
          `Queued for operator review (${reason}).`,
      })
      return { ok: true, memberId, inMind: true, note: `Added to Mind: ${reason}` }
    },
  })
}

export function createRemoveFromMindTool(ctx: AgentToolContext) {
  return defineTool({
    name: 'removeFromMind',
    label: 'Remove from Mind',
    description: 'Hide a member from the AI Mind tab without deleting roster history.',
    inputSchema: mindToggleSchema,
    outputSchema: z.object({
      ok: z.boolean(),
      memberId: z.string(),
      inMind: z.boolean(),
      note: z.string(),
    }),
    ui: {
      label: 'Removing from Mind',
      summary: () => 'Remove from Mind',
    },
    execute: async ({ memberId, reason }) => {
      const member = await getMember(memberId)
      if (!member || member.listenerId !== ctx.listenerId) {
        return { ok: false, memberId, inMind: false, note: 'Member not found.' }
      }
      await saveMember({ ...member, inMind: false })
      return { ok: true, memberId, inMind: false, note: `Removed from Mind: ${reason}` }
    },
  })
}

const updateMindSchema = z.object({
  memberId: z.string().min(1),
  aiMindThought: z.string().min(1).max(600).optional(),
  proposedDraft: z.string().max(800).optional(),
  outreachDirection: z.string().max(280).optional(),
  reason: z.string().min(1),
})

export function createUpdateMemberMindTool(ctx: AgentToolContext) {
  return defineTool({
    name: 'updateMemberMind',
    label: 'Update mind note',
    description:
      'Edit the latest mind thought and/or draft for a member without sending. Keeps them on Mind if already listed.',
    inputSchema: updateMindSchema,
    outputSchema: z.object({
      ok: z.boolean(),
      memberId: z.string(),
      note: z.string(),
    }),
    ui: {
      label: 'Updating mind note',
      summary: () => 'Update mind note',
    },
    execute: async (input) => {
      const member = await getMember(input.memberId)
      if (!member || member.listenerId !== ctx.listenerId) {
        return { ok: false, memberId: input.memberId, note: 'Member not found.' }
      }
      if (input.proposedDraft !== undefined && input.proposedDraft.trim()) {
        const lint = lintOutreachDraft(input.proposedDraft, 'direct', {
          maxLength: 450,
          disallowCalendar: true,
        })
        if (!lint.ok) {
          return {
            ok: false,
            memberId: input.memberId,
            note: `Draft blocked: ${lint.flags.map((f) => f.reason).join('; ')}`,
          }
        }
      }
      const stamped = nowIso()
      await saveMember({
        ...member,
        ...(input.aiMindThought ? { aiMindThought: input.aiMindThought } : {}),
        ...(input.proposedDraft !== undefined ? { proposedDraft: input.proposedDraft } : {}),
        ...(input.outreachDirection !== undefined
          ? { outreachDirection: input.outreachDirection }
          : {}),
        aiMindUpdatedAt: stamped,
        inMind: member.inMind ?? true,
        mindAddedAt: member.mindAddedAt ?? stamped,
      })
      return { ok: true, memberId: input.memberId, note: `Updated (${input.reason}).` }
    },
  })
}

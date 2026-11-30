import { z } from 'zod'
import {
  archiveLearning,
  createLearningInput,
  getLearning,
  listActiveLearningsForPrompt,
  listListenerLearnings,
  listWorkspaceLearnings,
  saveLearning,
} from '@/lib/repos/learnings-repo'
import { recallLearnings } from '@/lib/repos/learnings-memory'
import { learningKindSchema, learningScopeSchema } from '@/lib/schemas'
import { defineTool } from './types'
import type { AgentToolContext } from './context'

const learningOut = z.object({
  id: z.string(),
  scope: z.string(),
  kind: z.string(),
  title: z.string(),
  rule: z.string(),
  when: z.string().optional(),
  doInstead: z.string().optional(),
  status: z.string(),
})

export function createStoreLearningTool(ctx: AgentToolContext) {
  return defineTool({
    name: 'storeLearning',
    label: 'Store learning',
    description:
      'Persist what the operator MEANT as a durable operational learning — not a word-for-word quote. Infer the principle (who it applies to, what to stop doing, what to do instead), write a crisp rule a sharp teammate would keep. Saves also embed into the workspace cerebrum for recallLearnings RAG. Default scope=workspace. Use scope=listener only for “this group only”. Never store filler like “remember that” or paste their chat verbatim. Example: they say “those Mind cards are pitching the wrong angle for freelancers” → kind=qualification, rule about skipping freelancers when ICP is mid-market teams, doInstead=ask about team size first.',
    inputSchema: z.object({
      title: z
        .string()
        .min(3)
        .max(80)
        .describe('Short name for the principle, not a quote of the operator.'),
      rule: z
        .string()
        .min(8)
        .max(280)
        .describe(
          'Distilled operational rule in your own sharp words. Must be useful next week without the chat context.',
        ),
      kind: learningKindSchema.default('outreach'),
      scope: learningScopeSchema.default('workspace'),
      when: z
        .string()
        .max(120)
        .optional()
        .describe('Trigger pattern in plain language (when this rule fires).'),
      doInstead: z
        .string()
        .max(200)
        .optional()
        .describe('The better move — concrete angle or message posture.'),
      evidence: z
        .string()
        .max(400)
        .optional()
        .describe('Optional short paraphrase of why, not a transcript dump.'),
      reason: z.string().min(1),
    }),
    outputSchema: z.object({
      ok: z.boolean(),
      learning: learningOut.optional(),
      note: z.string(),
    }),
    ui: {
      label: 'Saving learning',
      summary: (input) => {
        const parsed = z
          .object({ title: z.string().optional(), reason: z.string().optional() })
          .safeParse(input)
        return parsed.success
          ? `Learning: ${parsed.data.title ?? parsed.data.reason ?? 'store'}`
          : 'Saving learning'
      },
    },
    execute: async ({ title, rule, kind, scope, when, doInstead, evidence, reason }) => {
      if (scope === 'listener' && !ctx.listenerId) {
        return { ok: false, note: 'No listener context for a listener-scoped learning.' }
      }
      const learning = await saveLearning(
        createLearningInput({
          workspaceId: ctx.workspaceId,
          scope,
          ...(scope === 'listener' ? { listenerId: ctx.listenerId } : {}),
          kind,
          title,
          rule,
          ...(when ? { when } : {}),
          ...(doInstead ? { doInstead } : {}),
          ...(evidence ? { evidence } : {}),
          source: 'agent',
        }),
      )
      return {
        ok: true,
        learning: {
          id: learning.id,
          scope: learning.scope,
          kind: learning.kind,
          title: learning.title,
          rule: learning.rule,
          ...(learning.when ? { when: learning.when } : {}),
          ...(learning.doInstead ? { doInstead: learning.doInstead } : {}),
          status: learning.status,
        },
        note: `Saved ${scope} learning (${reason}). It will guide future Mind + drafts.`,
      }
    },
  })
}

export function createListLearningsTool(ctx: AgentToolContext) {
  return defineTool({
    name: 'listLearnings',
    label: 'List learnings',
    description:
      'List durable operator learnings (workspace + this listener). Call before claiming what rules you follow, or when the operator asks what the brain remembers.',
    inputSchema: z.object({
      status: z.enum(['active', 'archived', 'all']).default('active'),
      scope: z.enum(['workspace', 'listener', 'all']).default('all'),
      kind: learningKindSchema.optional(),
      reason: z.string().min(1),
    }),
    outputSchema: z.object({
      total: z.number(),
      learnings: z.array(learningOut),
      note: z.string(),
    }),
    ui: {
      label: 'Checking learnings',
      summary: (input) => {
        const parsed = z.object({ reason: z.string().optional() }).safeParse(input)
        return parsed.success
          ? `Learnings: ${parsed.data.reason ?? 'list'}`
          : 'Checking learnings'
      },
    },
    execute: async ({ status, scope, kind, reason }) => {
      const workspace = await listWorkspaceLearnings(ctx.workspaceId)
      const listener = await listListenerLearnings(ctx.listenerId)
      let rows =
        scope === 'workspace'
          ? workspace
          : scope === 'listener'
            ? listener
            : [...listener, ...workspace]
      if (status !== 'all') rows = rows.filter((row) => row.status === status)
      if (kind) rows = rows.filter((row) => row.kind === kind)
      // If empty active brain, surface seed by loading prompt list once.
      if (rows.length === 0 && status === 'active') {
        rows = await listActiveLearningsForPrompt({
          workspaceId: ctx.workspaceId,
          listenerId: ctx.listenerId,
        })
        if (scope === 'workspace') rows = rows.filter((row) => row.scope === 'workspace')
        if (scope === 'listener') rows = rows.filter((row) => row.scope === 'listener')
        if (kind) rows = rows.filter((row) => row.kind === kind)
      }
      return {
        total: rows.length,
        learnings: rows.slice(0, 30).map((row) => ({
          id: row.id,
          scope: row.scope,
          kind: row.kind,
          title: row.title,
          rule: row.rule,
          ...(row.when ? { when: row.when } : {}),
          ...(row.doInstead ? { doInstead: row.doInstead } : {}),
          status: row.status,
        })),
        note:
          rows.length === 0
            ? `No learnings yet (${reason}).`
            : `${rows.length} learning(s) loaded (${reason}).`,
      }
    },
  })
}

export function createUpdateLearningTool(ctx: AgentToolContext) {
  return defineTool({
    name: 'updateLearning',
    label: 'Update learning',
    description:
      'Edit an existing learning (title, rule, when, doInstead, kind). Use after listLearnings.',
    inputSchema: z.object({
      learningId: z.string().min(1),
      title: z.string().min(3).max(80).optional(),
      rule: z.string().min(8).max(280).optional(),
      kind: learningKindSchema.optional(),
      when: z.string().max(120).optional(),
      doInstead: z.string().max(200).optional(),
      reason: z.string().min(1),
    }),
    outputSchema: z.object({
      ok: z.boolean(),
      learning: learningOut.optional(),
      note: z.string(),
    }),
    ui: {
      label: 'Updating learning',
      summary: () => 'Update learning',
    },
    execute: async ({ learningId, title, rule, kind, when, doInstead, reason }) => {
      const existing = await getLearning(ctx.workspaceId, learningId, ctx.listenerId)
      if (!existing) {
        return { ok: false, note: 'Learning not found.' }
      }
      if (
        existing.scope === 'listener' &&
        existing.listenerId &&
        existing.listenerId !== ctx.listenerId
      ) {
        return { ok: false, note: 'Learning belongs to another listener.' }
      }
      const next = await saveLearning({
        ...existing,
        ...(title ? { title: title.slice(0, 80) } : {}),
        ...(rule ? { rule: rule.slice(0, 280) } : {}),
        ...(kind ? { kind } : {}),
        ...(when !== undefined ? { when: when.slice(0, 120) } : {}),
        ...(doInstead !== undefined ? { doInstead: doInstead.slice(0, 200) } : {}),
      })
      return {
        ok: true,
        learning: {
          id: next.id,
          scope: next.scope,
          kind: next.kind,
          title: next.title,
          rule: next.rule,
          ...(next.when ? { when: next.when } : {}),
          ...(next.doInstead ? { doInstead: next.doInstead } : {}),
          status: next.status,
        },
        note: `Learning updated (${reason}).`,
      }
    },
  })
}

export function createArchiveLearningTool(ctx: AgentToolContext) {
  return defineTool({
    name: 'archiveLearning',
    label: 'Archive learning',
    description:
      'Archive a learning so it no longer injects into the prompt. Use when the operator says a rule is outdated.',
    inputSchema: z.object({
      learningId: z.string().min(1),
      reason: z.string().min(1),
    }),
    outputSchema: z.object({
      ok: z.boolean(),
      note: z.string(),
    }),
    ui: {
      label: 'Archiving learning',
      summary: () => 'Archive learning',
    },
    execute: async ({ learningId, reason }) => {
      const next = await archiveLearning({
        workspaceId: ctx.workspaceId,
        learningId,
        listenerId: ctx.listenerId,
      })
      if (!next) return { ok: false, note: 'Learning not found.' }
      return { ok: true, note: `Archived learning (${reason}).` }
    },
  })
}

export function createRecallLearningsTool(ctx: AgentToolContext) {
  return defineTool({
    name: 'recallLearnings',
    label: 'Recall learnings',
    description:
      'Semantic RAG over the workspace cerebrum (embedded operator learnings). Use when the always-on learnings block is thin for THIS situation, or the operator asks what we remember about a topic. Pass a short natural query (situation + angle), not a transcript dump.',
    inputSchema: z.object({
      query: z
        .string()
        .min(3)
        .max(240)
        .describe('What you need from memory — e.g. “freelancers vs mid-market ICP for Mind”.'),
      topK: z.number().int().min(1).max(12).default(6),
      reason: z.string().min(1),
    }),
    outputSchema: z.object({
      total: z.number(),
      matches: z.array(
        learningOut.extend({
          score: z.number(),
        }),
      ),
      note: z.string(),
    }),
    ui: {
      label: 'Recalling memory',
      summary: (input) => {
        const parsed = z
          .object({ query: z.string().optional(), reason: z.string().optional() })
          .safeParse(input)
        return parsed.success
          ? `Memory: ${parsed.data.query ?? parsed.data.reason ?? 'recall'}`
          : 'Recalling memory'
      },
    },
    execute: async ({ query, topK, reason }) => {
      const hits = await recallLearnings({
        workspaceId: ctx.workspaceId,
        listenerId: ctx.listenerId,
        query,
        topK,
      })
      return {
        total: hits.length,
        matches: hits.map(({ learning, score }) => ({
          id: learning.id,
          scope: learning.scope,
          kind: learning.kind,
          title: learning.title,
          rule: learning.rule,
          ...(learning.when ? { when: learning.when } : {}),
          ...(learning.doInstead ? { doInstead: learning.doInstead } : {}),
          status: learning.status,
          score: Math.round(score * 1000) / 1000,
        })),
        note:
          hits.length === 0
            ? `No cerebrum hits for that query (${reason}).`
            : `Recalled ${hits.length} learning(s) (${reason}).`,
      }
    },
  })
}

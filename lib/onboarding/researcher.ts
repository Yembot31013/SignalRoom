import { generateText, Output, stepCountIs, tool } from 'ai'
import { z } from 'zod'
import { hasAnyAiKey, pickConfiguredModelId, resolveLanguageModel } from '@/lib/ai/provider'
import { DEFAULT_MODEL_ID } from '@/lib/ai/models'
import { projectBrief } from '@/lib/docs/brief'
import { filled } from '@/lib/docs/empty'
import { logger } from '@/lib/logger'
import type { OnboardingEvent } from '@/lib/onboarding/events'
import {
  applyFaqNote,
  applyListNote,
  applyStringNote,
  emptyStringFields,
  LIST_NOTE_FIELDS,
  STRING_NOTE_FIELDS,
} from '@/lib/onboarding/notes'
import { fieldLabel, gapLabels } from '@/lib/onboarding/field-labels'
import { RESEARCHER_INSTRUCTIONS, SYNTHESIS_INSTRUCTIONS } from '@/lib/onboarding/prompt'
import { pathnameLabel, SiteResearchSession } from '@/lib/onboarding/site-session'
import type { FilledField, ProjectDocs } from '@/lib/schemas'
import { nowIso } from '@/lib/schemas'

export const ONBOARDING_MODEL_ID = DEFAULT_MODEL_ID

const synthesisSchema = z.object({
  whoItsNotFor: z.string(),
  icpIndustries: z.array(z.string()),
  companySize: z.string(),
  decisionMakers: z.array(z.string()),
  geographies: z.array(z.string()),
  jobsToBeDone: z.array(z.string()),
  painTriggers: z.array(z.string()),
  currentAlternatives: z.array(z.string()),
  qualificationNotes: z.string(),
  exclusions: z.array(z.string()),
  tone: z.string(),
  objections: z.string(),
  forbiddenClaims: z.string(),
  doSay: z.array(z.string()),
  dontSay: z.array(z.string()),
  firstDmApproach: z.string(),
  qualifyingQuestions: z.array(z.string()),
  handoffWhen: z.string(),
  successLooksLike: z.string(),
  neverDo: z.array(z.string()),
})

type Emit = (event: OnboardingEvent) => void

function keepOrFill(current: FilledField, next: string): FilledField {
  if (current.value.trim()) return current
  const trimmed = next.trim()
  return trimmed ? filled(trimmed, 'ai') : current
}

function mergeListPreferExisting(current: string[], next: string[]): string[] {
  if (current.length > 0) return current
  return next.map((item) => item.trim()).filter((item) => item.length > 0).slice(0, 12)
}

export async function researchProductDocs(
  session: SiteResearchSession,
  seed: ProjectDocs,
  emit: Emit,
): Promise<ProjectDocs> {
  if (!hasAnyAiKey()) {
    emit({
      kind: 'extracting',
      message: 'No Gemini or OpenAI API key — homepage facts only. Add GOOGLE_GENERATIVE_AI_API_KEY or OPENAI_API_KEY.',
    })
    return seed
  }
  const modelId = pickConfiguredModelId()
  if (!modelId) return seed
  let docs = seed
  const model = resolveLanguageModel(modelId)
  const tools = {
    listPages: tool({
      description: 'Check remaining gaps and unread URLs. Call this often — before each new hunt.',
      inputSchema: z.object({
        focus: z.string().optional().describe('Optional gap to prioritize in the listing'),
      }),
      execute: async ({ focus }) => {
        const stillEmpty = emptyStringFields(docs)
        const gaps = gapLabels(stillEmpty)
        const unread = session.unread().slice(0, 40)
        const priorityUnread = session.priorityUnread().slice(0, 16)
        emit({
          kind: 'thinking',
          lookingFor: focus?.trim() || undefined,
          gaps,
          message: focus?.trim()
            ? `Checking gaps — next hunt: ${focus.trim()}. Still open: ${gaps.slice(0, 4).join(', ') || 'none'}.`
            : gaps.length > 0
              ? `Reviewing gaps. Still need: ${gaps.slice(0, 5).join(', ')}. ${unread.length} unread · ${priorityUnread.length} high-value.`
              : 'Gaps look covered. Ready to stop inventing and finish research.',
        })
        return {
          opened: session.pages().map((page) => ({ url: page.url, title: page.title })),
          unread,
          priorityUnread,
          rootUrl: session.rootUrl,
          stillEmpty,
          pagesLeft: Math.max(0, session.maxPages - session.pages().length),
        }
      },
    }),
    openPage: tool({
      description:
        'Fetch one page on this company site (including root domain) for a missing fact — prefer pricing, about, product, customers.',
      inputSchema: z.object({
        url: z.string().min(1),
        lookingFor: z.string().min(1).describe('What fact you hope this page answers'),
      }),
      execute: async ({ url, lookingFor }) => {
        emit({
          kind: 'thinking',
          lookingFor,
          gaps: gapLabels(emptyStringFields(docs)),
          message: `Gap chase: “${lookingFor}” — opening ${pathnameLabel(url)}.`,
        })
        emit({
          kind: 'fetching',
          url,
          pagesRead: session.pages().length,
          message: `Opening ${pathnameLabel(url)} for “${lookingFor}”…`,
        })
        const result = await session.open(url)
        if (!result.ok) {
          emit({
            kind: 'skipped',
            url,
            message: skippedPageMessage(url, result.message),
          })
          return result
        }
        if (!result.alreadyOpened) {
          emit({
            kind: 'page',
            url: result.card.url,
            title: result.card.title || pathnameLabel(result.card.url),
            snippet: result.card.description || result.card.copy.slice(0, 180),
            jsShell: result.card.jsShell,
            message: result.card.jsShell
              ? `Thin page at ${pathnameLabel(result.card.url)} — using what is visible.`
              : `Read ${result.card.title || pathnameLabel(result.card.url)} for ${lookingFor}`,
          })
        }
        return result
      },
    }),
    searchOpenedPages: tool({
      description: 'Keyword search over pages already opened. Prefer this before fetching another URL.',
      inputSchema: z.object({ query: z.string().min(1) }),
      execute: async ({ query }) => {
        const hits = session.search(query)
        emit({
          kind: 'search',
          query,
          hits: hits.length,
          message: hits.length
            ? `Searched opened pages for “${query}” — ${hits.length} hit${hits.length === 1 ? '' : 's'}`
            : `Searched opened pages for “${query}” — nothing yet`,
        })
        return { hits }
      },
    }),
    noteFinding: tool({
      description: 'Save one evidence-backed field. Empty values are ignored.',
      inputSchema: z.object({
        field: z.enum(STRING_NOTE_FIELDS),
        value: z.string(),
        evidenceUrl: z.string(),
      }),
      execute: async ({ field, value, evidenceUrl }) => {
        const before = docs
        docs = applyStringNote(docs, field, value)
        if (docs !== before) {
          emit({
            kind: 'insight',
            label: fieldLabel(field),
            value: value.trim(),
            message: `Filled “${fieldLabel(field)}” from ${pathnameLabel(evidenceUrl)} — back to remaining gaps.`,
          })
        }
        return { saved: docs !== before, field }
      },
    }),
    noteList: tool({
      description: 'Save a list field (buyers, pains, competitors, FAQ-adjacent chips).',
      inputSchema: z.object({
        field: z.enum(LIST_NOTE_FIELDS),
        values: z.array(z.string()),
        evidenceUrl: z.string(),
      }),
      execute: async ({ field, values, evidenceUrl }) => {
        const before = docs
        docs = applyListNote(docs, field, values)
        if (docs !== before) {
          emit({
            kind: 'insight',
            label: fieldLabel(field),
            value: values.join(', '),
            message: `Filled “${fieldLabel(field)}” from ${pathnameLabel(evidenceUrl)} — checking what’s still empty.`,
          })
        }
        return { saved: docs !== before, field }
      },
    }),
    noteFaq: tool({
      description: 'Save a FAQ pair only if both question and answer appear on the site.',
      inputSchema: z.object({
        question: z.string(),
        answer: z.string(),
        evidenceUrl: z.string(),
      }),
      execute: async ({ question, answer, evidenceUrl }) => {
        const before = docs
        docs = applyFaqNote(docs, { question, answer })
        if (docs !== before) {
          emit({
            kind: 'insight',
            label: 'FAQ',
            value: question.trim(),
            message: `Noted FAQ from ${pathnameLabel(evidenceUrl)}`,
          })
        }
        return { saved: docs !== before }
      },
    }),
    finishResearch: tool({
      description: 'Call when further pages will not fill remaining gaps without guessing.',
      inputSchema: z.object({
        reason: z.string(),
      }),
      execute: async ({ reason }) => {
        emit({
          kind: 'extracting',
          message: `Stopping the hunt — ${reason}`,
        })
        return { done: true as const }
      },
    }),
  }

  emit({
    kind: 'thinking',
    gaps: gapLabels(emptyStringFields(docs)),
    message: 'Starting gap loop: check what’s empty, search, open one page, note facts, repeat.',
  })
  try {
    await generateText({
      model,
      instructions: RESEARCHER_INSTRUCTIONS,
      prompt: `Website: ${session.startUrl}
Company root: ${session.rootUrl}

Homepage is already open. Priority catalog (pricing, about, root home, etc.) is seeded.
Run a deep gap loop: pricing → company story → product → proof → commercial details.
Open many high-value pages within budget. Do not fabricate.`,
      tools,
      stopWhen: stepCountIs(40),
      prepareStep: ({ stepNumber }) => {
        if (stepNumber === 0 || stepNumber % 3 === 0) {
          const stillEmpty = emptyStringFields(docs)
          const gaps = gapLabels(stillEmpty)
          emit({
            kind: 'thinking',
            gaps,
            message:
              gaps.length > 0
                ? `Loop check — still chasing: ${gaps.slice(0, 5).join(', ')}.`
                : 'Loop check — no critical empties left from the site.',
          })
          return {
            instructions: `${RESEARCHER_INSTRUCTIONS}

Still empty: ${stillEmpty.join(', ') || 'none'}
Priority unread: ${session
              .priorityUnread()
              .slice(0, 12)
              .map((entry) => entry.url)
              .join(', ')}
Other unread: ${session
              .unread()
              .slice(0, 10)
              .map((entry) => entry.url)
              .join(', ')}
Pages left: ${Math.max(0, session.maxPages - session.pages().length)}

Call listPages, then open the best next page (pricing/about/root if still unread). Do not invent.`,
          }
        }
        return undefined
      },
    })
  } catch (error) {
    logger.warn('onboarding.research', 'researcher loop failed', {
      error: error instanceof Error ? error.message : 'unknown',
    })
  }
  return { ...docs, extractedAt: nowIso() }
}

export async function synthesizeSalesEnablement(docs: ProjectDocs, emit: Emit): Promise<ProjectDocs> {
  if (!hasAnyAiKey()) return docs
  const facts = projectBrief(docs)
  if (!facts.includes('Brand:')) return docs
  emit({
    kind: 'enriching',
    message: 'Evidence locked. Drafting ICP + first-DM playbook from verified facts only.',
  })
  const modelId = pickConfiguredModelId()
  if (!modelId) return docs
  try {
    const { output } = await generateText({
      model: resolveLanguageModel(modelId),
      instructions: SYNTHESIS_INSTRUCTIONS,
      prompt: `Verified facts:\n${facts}`,
      output: Output.object({ schema: synthesisSchema }),
    })
    if (!output) return docs
    const next: ProjectDocs = {
      ...docs,
      positioning: {
        ...docs.positioning,
        whoItsNotFor: keepOrFill(docs.positioning.whoItsNotFor, output.whoItsNotFor),
      },
      icp: {
        industries: mergeListPreferExisting(docs.icp.industries, output.icpIndustries),
        companySize: keepOrFill(docs.icp.companySize, output.companySize),
        decisionMakers: mergeListPreferExisting(docs.icp.decisionMakers, output.decisionMakers),
        geographies: mergeListPreferExisting(docs.icp.geographies, output.geographies),
        jobsToBeDone: mergeListPreferExisting(docs.icp.jobsToBeDone, output.jobsToBeDone),
        painTriggers: mergeListPreferExisting(docs.icp.painTriggers, output.painTriggers),
        currentAlternatives: mergeListPreferExisting(docs.icp.currentAlternatives, output.currentAlternatives),
        qualificationNotes: keepOrFill(docs.icp.qualificationNotes, output.qualificationNotes),
        exclusions: mergeListPreferExisting(docs.icp.exclusions, output.exclusions),
      },
      voice: {
        ...docs.voice,
        tone: keepOrFill(docs.voice.tone, output.tone),
        objections: keepOrFill(docs.voice.objections, output.objections),
        forbiddenClaims: keepOrFill(docs.voice.forbiddenClaims, output.forbiddenClaims),
        doSay: mergeListPreferExisting(docs.voice.doSay, output.doSay),
        dontSay: mergeListPreferExisting(docs.voice.dontSay, output.dontSay),
      },
      playbook: {
        firstDmApproach: output.firstDmApproach.trim()
          ? filled(output.firstDmApproach.trim(), 'ai')
          : docs.playbook.firstDmApproach,
        qualifyingQuestions: mergeListPreferExisting(docs.playbook.qualifyingQuestions, output.qualifyingQuestions),
        handoffWhen: output.handoffWhen.trim()
          ? filled(output.handoffWhen.trim(), 'ai')
          : docs.playbook.handoffWhen,
        successLooksLike: keepOrFill(docs.playbook.successLooksLike, output.successLooksLike),
        neverDo: mergeListPreferExisting(docs.playbook.neverDo, output.neverDo),
      },
      extractedAt: nowIso(),
    }
    if (next.playbook.firstDmApproach.value) {
      emit({
        kind: 'insight',
        label: 'First DM',
        value: next.playbook.firstDmApproach.value,
        message: 'Playbook drafted from verified product facts.',
      })
    }
    return next
  } catch (error) {
    logger.warn('onboarding.research', 'synthesis failed', {
      error: error instanceof Error ? error.message : 'unknown',
    })
    return docs
  }
}

function skippedPageMessage(url: string, reason: string): string {
  const path = pathnameLabel(url)
  if (/404|410|nothing found/i.test(reason)) {
    return `Skipped ${path} — page not found. Continuing with what we already have.`
  }
  if (/403|401|blocked|login|bots/i.test(reason)) {
    return `Skipped ${path} — site blocked that page. Continuing with opened pages.`
  }
  if (/429|slow down/i.test(reason)) {
    return `Skipped ${path} — rate limited. Backing off and using opened pages.`
  }
  if (/timeout|too long/i.test(reason)) {
    return `Skipped ${path} — timed out. Continuing with opened pages.`
  }
  return `Skipped ${path} — ${reason}`
}

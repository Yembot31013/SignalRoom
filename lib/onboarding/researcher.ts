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
  LIST_NOTE_FIELDS,
  researchGapFields,
  STRING_NOTE_FIELDS,
} from '@/lib/onboarding/notes'
import { fieldLabel, gapLabels } from '@/lib/onboarding/field-labels'
import { RESEARCHER_INSTRUCTIONS, SYNTHESIS_INSTRUCTIONS } from '@/lib/onboarding/prompt'
import { pathnameLabel, SiteResearchSession } from '@/lib/onboarding/site-session'
import type { FilledField, ProjectDocs } from '@/lib/schemas'
import { nowIso } from '@/lib/schemas'

export const ONBOARDING_MODEL_ID = DEFAULT_MODEL_ID

const faqSchema = z.object({
  question: z.string(),
  answer: z.string(),
})

const synthesisSchema = z.object({
  whoItsNotFor: z.string(),
  markets: z.array(z.string()),
  competitors: z.array(z.string()),
  icpIndustries: z.array(z.string()),
  companySize: z.string(),
  decisionMakers: z.array(z.string()),
  geographies: z.array(z.string()),
  jobsToBeDone: z.array(z.string()),
  painTriggers: z.array(z.string()),
  currentAlternatives: z.array(z.string()),
  qualificationNotes: z.string(),
  exclusions: z.array(z.string()),
  packaging: z.string(),
  typicalDeal: z.string(),
  salesCycle: z.string(),
  timeToValue: z.string(),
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
  faq: z.array(faqSchema),
})

type Emit = (event: OnboardingEvent) => void

function keepOrFill(current: FilledField, next: string): FilledField {
  if (current.value.trim()) return current
  const trimmed = next.trim()
  return trimmed ? filled(trimmed, 'ai') : current
}

/** Synthesis should overwrite empty judgment fields (voice/playbook seeds stay blank on purpose). */
function preferAiFill(current: FilledField, next: string): FilledField {
  const trimmed = next.trim()
  if (!trimmed) return current
  return filled(trimmed, 'ai')
}

function mergeListPreferExisting(current: string[], next: string[]): string[] {
  if (current.length > 0) return current
  return next.map((item) => item.trim()).filter((item) => item.length > 0).slice(0, 12)
}

/** Prefer AI voice/playbook lists so product-specific copy replaces empty seeds. */
function mergeListPreferAi(current: string[], next: string[]): string[] {
  const cleaned = next.map((item) => item.trim()).filter((item) => item.length > 0)
  if (cleaned.length > 0) return cleaned.slice(0, 12)
  return current
}

function mergeFaq(
  existing: ProjectDocs['faq'],
  drafted: Array<{ question: string; answer: string }>,
): ProjectDocs['faq'] {
  return drafted.reduce(
    (faq, item) => {
      const question = item.question.trim()
      const answer = item.answer.trim()
      if (!question || !answer) return faq
      if (faq.some((row) => row.question === question)) return faq
      return [...faq, { question, answer }].slice(0, 10)
    },
    existing,
  )
}

async function prefetchPriorityPages(session: SiteResearchSession, emit: Emit, limit = 12): Promise<void> {
  const targets = session.priorityUnread().slice(0, limit)
  for (const entry of targets) {
    if (session.pages().length >= session.maxPages) break
    emit({
      kind: 'fetching',
      url: entry.url,
      pagesRead: session.pages().length,
      message: `Prefetching ${pathnameLabel(entry.url)}…`,
    })
    const result = await session.open(entry.url)
    if (!result.ok) {
      emit({
        kind: 'skipped',
        url: entry.url,
        message: skippedPageMessage(entry.url, result.message),
      })
      continue
    }
    if (result.alreadyOpened) continue
    emit({
      kind: 'page',
      url: result.card.url,
      title: result.card.title || pathnameLabel(result.card.url),
      snippet: result.card.description || result.card.copy.slice(0, 180),
      jsShell: result.card.jsShell,
      message: result.card.jsShell
        ? `Thin page at ${pathnameLabel(result.card.url)} — using what is visible.`
        : `Read ${result.card.title || pathnameLabel(result.card.url)}`,
    })
  }
}

function backfillPricingFromPages(docs: ProjectDocs, session: SiteResearchSession): ProjectDocs {
  if (docs.commercial.pricing.value.trim()) return docs
  const prices = session
    .pages()
    .flatMap((page) => [...page.prices, ...page.offers])
    .filter((item, index, all) => all.indexOf(item) === index)
    .slice(0, 10)
  if (prices.length === 0) return docs
  return applyStringNote(docs, 'commercial.pricing', prices.join(' · '), 'crawl')
}

export async function researchProductDocs(
  session: SiteResearchSession,
  seed: ProjectDocs,
  emit: Emit,
): Promise<ProjectDocs> {
  if (!hasAnyAiKey()) {
    emit({
      kind: 'extracting',
      message:
        'No AI API key — homepage facts only. Add GOOGLE_GENERATIVE_AI_API_KEY (recommended), OPENAI_API_KEY, and/or ANTHROPIC_API_KEY.',
    })
    return seed
  }
  const modelId = pickConfiguredModelId()
  if (!modelId) return seed
  let docs = seed
  const model = resolveLanguageModel(modelId)

  emit({
    kind: 'thinking',
    gaps: gapLabels(researchGapFields(docs)),
    message: 'Checking robots.txt + sitemap for real URLs before guessing paths.',
  })
  try {
    const sitemap = await session.ingestSitemaps()
    emit({
      kind: 'thinking',
      gaps: gapLabels(researchGapFields(docs)),
      message:
        sitemap.urls > 0
          ? `Sitemap catalog ready — ${sitemap.urls} high-value URL${sitemap.urls === 1 ? '' : 's'} from ${sitemap.sitemapFiles} file${sitemap.sitemapFiles === 1 ? '' : 's'}. Opening those next.`
          : 'No usable sitemap — falling back to nav links and a short list of common paths.',
    })
  } catch {
    emit({
      kind: 'thinking',
      gaps: gapLabels(researchGapFields(docs)),
      message: 'Sitemap unavailable — using nav links and common paths.',
    })
  }
  emit({
    kind: 'thinking',
    gaps: gapLabels(researchGapFields(docs)),
    message: 'Opening high-value pages first (pricing, about, product) before the gap loop.',
  })
  await prefetchPriorityPages(session, emit)
  docs = backfillPricingFromPages(docs, session)

  const tools = {
    listPages: tool({
      description: 'Check remaining gaps (strings AND lists) and unread URLs. Call this often — before each new hunt.',
      inputSchema: z.object({
        focus: z.string().optional().describe('Optional gap to prioritize in the listing'),
      }),
      execute: async ({ focus }) => {
        const stillEmpty = researchGapFields(docs)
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
        'Fetch one page on this company site (including root domain) for a missing fact — prefer pricing, about, product, customers. Prefer priorityUnread nav links over guessed paths.',
      inputSchema: z.object({
        url: z.string().min(1),
        lookingFor: z.string().min(1).describe('What fact you hope this page answers'),
      }),
      execute: async ({ url, lookingFor }) => {
        emit({
          kind: 'thinking',
          lookingFor,
          gaps: gapLabels(researchGapFields(docs)),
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
      description: 'Save a list field (markets, competitors, buyers, pains, exclusions, FAQ-adjacent chips).',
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
    gaps: gapLabels(researchGapFields(docs)),
    message: 'Starting gap loop: check what’s empty (including Markets / Competitors / Buyers), search, open, note, repeat.',
  })
  try {
    await generateText({
      model,
      instructions: RESEARCHER_INSTRUCTIONS,
      prompt: `Website: ${session.startUrl}
Company root: ${session.rootUrl}

Homepage + priority pages may already be open. Prefer real nav links over guessed paths.
Run a deep gap loop: pricing → markets/competitors → buyers/exclusions → product → commercial → proof.
Open many high-value pages within budget. Do not fabricate site facts.`,
      tools,
      stopWhen: stepCountIs(48),
      prepareStep: ({ stepNumber }) => {
        if (stepNumber === 0 || stepNumber % 3 === 0) {
          const stillEmpty = researchGapFields(docs)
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
Opened: ${session.pages().length}

Call listPages, then open the best next page (pricing/about/product if still unread). Chase list gaps too. Do not invent.`,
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
  docs = backfillPricingFromPages(docs, session)
  return { ...docs, extractedAt: nowIso() }
}

export async function synthesizeSalesEnablement(docs: ProjectDocs, emit: Emit): Promise<ProjectDocs> {
  if (!hasAnyAiKey()) return docs
  const facts = projectBrief(docs)
  if (!facts.includes('Brand:')) return docs
  emit({
    kind: 'enriching',
    message: 'Evidence locked. Drafting markets, ICP, commercial judgment, FAQ, and first-DM playbook.',
  })
  const modelId = pickConfiguredModelId()
  if (!modelId) return docs
  try {
    const booking = docs.commercial.calendarLink.value.trim()
    const { output } = await generateText({
      model: resolveLanguageModel(modelId),
      instructions: SYNTHESIS_INSTRUCTIONS,
      prompt: `Verified facts:\n${facts}

Booking / calendar link: ${booking || 'none found'}

Fill Markets, Competitors, Who it's not for, Decision makers, Exclusions, Commercial judgment, FAQ, and product-specific Do say / Never say / First DM / Never do.
Be opinionated for THIS brand. If a booking link exists, teach when to offer it — do not ban “book a session”. Only leave blank what is truly unknowable.`,
      output: Output.object({ schema: synthesisSchema }),
    })
    if (!output) return docs
    const next: ProjectDocs = {
      ...docs,
      company: {
        ...docs.company,
        markets: mergeListPreferExisting(docs.company.markets, output.markets),
        competitors: mergeListPreferExisting(docs.company.competitors, output.competitors),
      },
      positioning: {
        ...docs.positioning,
        whoItsNotFor: preferAiFill(docs.positioning.whoItsNotFor, output.whoItsNotFor),
      },
      icp: {
        industries: mergeListPreferExisting(docs.icp.industries, output.icpIndustries),
        companySize: preferAiFill(docs.icp.companySize, output.companySize),
        decisionMakers: mergeListPreferExisting(docs.icp.decisionMakers, output.decisionMakers),
        geographies: mergeListPreferExisting(docs.icp.geographies, output.geographies),
        jobsToBeDone: mergeListPreferExisting(docs.icp.jobsToBeDone, output.jobsToBeDone),
        painTriggers: mergeListPreferExisting(docs.icp.painTriggers, output.painTriggers),
        currentAlternatives: mergeListPreferExisting(docs.icp.currentAlternatives, output.currentAlternatives),
        qualificationNotes: preferAiFill(docs.icp.qualificationNotes, output.qualificationNotes),
        exclusions: mergeListPreferExisting(docs.icp.exclusions, output.exclusions),
      },
      commercial: {
        ...docs.commercial,
        packaging: preferAiFill(docs.commercial.packaging, output.packaging),
        typicalDeal: preferAiFill(docs.commercial.typicalDeal, output.typicalDeal),
        salesCycle: preferAiFill(docs.commercial.salesCycle, output.salesCycle),
        timeToValue: preferAiFill(docs.commercial.timeToValue, output.timeToValue),
      },
      voice: {
        ...docs.voice,
        tone: preferAiFill(docs.voice.tone, output.tone),
        objections: preferAiFill(docs.voice.objections, output.objections),
        forbiddenClaims: preferAiFill(docs.voice.forbiddenClaims, output.forbiddenClaims),
        doSay: mergeListPreferAi(docs.voice.doSay, output.doSay),
        dontSay: mergeListPreferAi(docs.voice.dontSay, output.dontSay),
      },
      playbook: {
        ...docs.playbook,
        firstDmApproach: preferAiFill(docs.playbook.firstDmApproach, output.firstDmApproach),
        qualifyingQuestions: mergeListPreferAi(
          docs.playbook.qualifyingQuestions,
          output.qualifyingQuestions,
        ),
        handoffWhen: preferAiFill(docs.playbook.handoffWhen, output.handoffWhen),
        successLooksLike: preferAiFill(docs.playbook.successLooksLike, output.successLooksLike),
        neverDo: mergeListPreferAi(docs.playbook.neverDo, output.neverDo),
        softChallengerEnabled: docs.playbook.softChallengerEnabled ?? false,
      },
      faq: mergeFaq(docs.faq, output.faq ?? []),
      extractedAt: nowIso(),
    }
    if (next.company.markets.length > 0 || next.playbook.firstDmApproach.value) {
      emit({
        kind: 'insight',
        label: next.company.markets.length > 0 ? 'Markets' : 'First DM',
        value:
          next.company.markets.length > 0
            ? next.company.markets.join(', ')
            : next.playbook.firstDmApproach.value,
        message: 'Playbook + commercial judgment drafted from verified product facts.',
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
  if (/already skipped/i.test(reason)) {
    return `Skipped ${path} — already tried. Using opened pages.`
  }
  return `Skipped ${path} — ${reason}`
}

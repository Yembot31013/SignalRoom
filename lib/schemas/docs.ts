import { z } from 'zod'
import { isoDateSchema } from './common'

export const fieldSourceSchema = z.enum(['ai', 'user', 'crawl'])

export const filledFieldSchema = z.object({
  value: z.string(),
  source: fieldSourceSchema,
})

export const projectDocumentSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  summary: z.string(),
  tags: z.array(z.string()),
  lastUpdated: z.string().min(1),
  sourceUrl: z.string().url().optional(),
  blobUrl: z.string().url().optional(),
})

export const faqItemSchema = z.object({
  question: z.string(),
  answer: z.string(),
})

export const projectDocsSchema = z.object({
  company: z.object({
    name: filledFieldSchema,
    legalName: filledFieldSchema,
    tagline: filledFieldSchema,
    website: filledFieldSchema,
    location: filledFieldSchema,
    markets: z.array(z.string()),
    industry: filledFieldSchema,
    description: filledFieldSchema,
    competitors: z.array(z.string()),
    founded: filledFieldSchema,
    team: filledFieldSchema,
    contactEmail: filledFieldSchema,
    socials: z.array(z.string()),
  }),
  positioning: z.object({
    category: filledFieldSchema,
    oneLiner: filledFieldSchema,
    problem: filledFieldSchema,
    solution: filledFieldSchema,
    outcomes: filledFieldSchema,
    whoItsFor: filledFieldSchema,
    whoItsNotFor: filledFieldSchema,
    exampleClients: z.array(z.string()),
  }),
  icp: z.object({
    industries: z.array(z.string()),
    companySize: filledFieldSchema,
    decisionMakers: z.array(z.string()),
    geographies: z.array(z.string()),
    jobsToBeDone: z.array(z.string()),
    painTriggers: z.array(z.string()),
    currentAlternatives: z.array(z.string()),
    qualificationNotes: filledFieldSchema,
    exclusions: z.array(z.string()),
  }),
  commercial: z.object({
    pricing: filledFieldSchema,
    packaging: filledFieldSchema,
    typicalDeal: filledFieldSchema,
    salesCycle: filledFieldSchema,
    timeToValue: filledFieldSchema,
    calendarLink: filledFieldSchema,
  }),
  product: z.object({
    howItWorks: filledFieldSchema,
    capabilities: filledFieldSchema,
    useCases: filledFieldSchema,
    integrations: filledFieldSchema,
    proof: filledFieldSchema,
    differentiator: filledFieldSchema,
    limitations: filledFieldSchema,
    security: filledFieldSchema,
  }),
  voice: z.object({
    tone: filledFieldSchema,
    languages: z.array(z.string()),
    objections: filledFieldSchema,
    forbiddenClaims: filledFieldSchema,
    doSay: z.array(z.string()),
    dontSay: z.array(z.string()),
    inGroupRule: filledFieldSchema,
  }),
  playbook: z.object({
    firstDmApproach: filledFieldSchema,
    qualifyingQuestions: z.array(z.string()),
    handoffWhen: filledFieldSchema,
    successLooksLike: filledFieldSchema,
    neverDo: z.array(z.string()),
  }),
  faq: z.array(faqItemSchema),
  documents: z.array(projectDocumentSchema),
  extractedAt: isoDateSchema.optional(),
  sourceUrl: z.string().url().optional(),
})

export type ProjectDocs = z.infer<typeof projectDocsSchema>
export type ProjectDocument = z.infer<typeof projectDocumentSchema>
export type FilledField = z.infer<typeof filledFieldSchema>
export type FaqItem = z.infer<typeof faqItemSchema>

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

/** Evidence status for anti-hallucination in Sales OS drafts. */
export const proofClaimStatusSchema = z.enum(['Verified', 'Inferred', 'Unknown'])

export const proofClaimSchema = z.object({
  claim: z.string().min(1).max(280),
  status: proofClaimStatusSchema,
})

/** Fixed video slots available on every workspace (product-agnostic). */
export const projectVideoSlotKeySchema = z.enum([
  'pitch',
  'productExplainer',
  'howItWorks',
  'socialProof',
  'objectionHandler',
])

export const projectVideoAssetSchema = z.object({
  /** Public blob / CDN URL used when sending the video. */
  url: z.string().min(1).optional(),
  fileName: z.string().max(240).optional(),
  mimeType: z.string().max(120).optional(),
  byteSize: z.number().int().nonnegative().optional(),
  durationSec: z.number().nonnegative().optional(),
  /** What the video covers — agent uses this to stay accurate. */
  description: z.string().max(4000).default(''),
  /** When outreach / inbox should attach or offer this video. */
  whenToUse: z.string().max(800).default(''),
  uploadedAt: isoDateSchema.optional(),
})

export const customProjectVideoSchema = projectVideoAssetSchema.extend({
  id: z.string().min(1),
  /** Empty until the operator names it — brief falls back to “Custom video”. */
  title: z.string().max(120).default(''),
})

const emptyVideoAsset = { description: '', whenToUse: '' }

export const projectMediaSchema = z.object({
  videos: z
    .object({
      pitch: projectVideoAssetSchema.default(emptyVideoAsset),
      productExplainer: projectVideoAssetSchema.default(emptyVideoAsset),
      howItWorks: projectVideoAssetSchema.default(emptyVideoAsset),
      socialProof: projectVideoAssetSchema.default(emptyVideoAsset),
      objectionHandler: projectVideoAssetSchema.default(emptyVideoAsset),
    })
    .default({
      pitch: emptyVideoAsset,
      productExplainer: emptyVideoAsset,
      howItWorks: emptyVideoAsset,
      socialProof: emptyVideoAsset,
      objectionHandler: emptyVideoAsset,
    }),
  /** Operator-defined clips beyond the fixed slots. */
  customVideos: z.array(customProjectVideoSchema).default([]),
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
    /** Structured proof claims — only Verified may be stated as fact in drafts. */
    proofClaims: z.array(proofClaimSchema).default([]),
  }),
  voice: z.object({
    tone: filledFieldSchema,
    languages: z.array(z.string()),
    objections: filledFieldSchema,
    forbiddenClaims: filledFieldSchema,
    doSay: z.array(z.string()),
    dontSay: z.array(z.string()),
    inGroupRule: filledFieldSchema,
    /** Soft-Challenger one-liner when playbook.softChallengerEnabled is on. */
    insightHook: filledFieldSchema.default({ value: '', source: 'ai' }),
  }),
  playbook: z.object({
    firstDmApproach: filledFieldSchema,
    qualifyingQuestions: z.array(z.string()),
    handoffWhen: filledFieldSchema,
    successLooksLike: filledFieldSchema,
    neverDo: z.array(z.string()),
    /** Opt-in: one soft reframe from voice.insightHook + soft ask (off by default). */
    softChallengerEnabled: z.boolean().default(false),
  }),
  faq: z.array(faqItemSchema),
  documents: z.array(projectDocumentSchema),
  /** Pitch / explainer videos — fixed slots + custom. Defaults for older workspaces. */
  media: projectMediaSchema.default({
    videos: {
      pitch: emptyVideoAsset,
      productExplainer: emptyVideoAsset,
      howItWorks: emptyVideoAsset,
      socialProof: emptyVideoAsset,
      objectionHandler: emptyVideoAsset,
    },
    customVideos: [],
  }),
  extractedAt: isoDateSchema.optional(),
  sourceUrl: z.string().url().optional(),
})

export type ProjectDocs = z.infer<typeof projectDocsSchema>
export type ProjectDocument = z.infer<typeof projectDocumentSchema>
export type FilledField = z.infer<typeof filledFieldSchema>
export type FaqItem = z.infer<typeof faqItemSchema>
export type ProofClaim = z.infer<typeof proofClaimSchema>
export type ProofClaimStatus = z.infer<typeof proofClaimStatusSchema>
export type ProjectVideoSlotKey = z.infer<typeof projectVideoSlotKeySchema>
export type ProjectVideoAsset = z.infer<typeof projectVideoAssetSchema>
export type CustomProjectVideo = z.infer<typeof customProjectVideoSchema>
export type ProjectMedia = z.infer<typeof projectMediaSchema>

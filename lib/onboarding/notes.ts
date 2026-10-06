import { filled } from '@/lib/docs/empty'
import type { ProjectDocs } from '@/lib/schemas'
import { nowIso } from '@/lib/schemas'

export const STRING_NOTE_FIELDS = [
  'company.name',
  'company.legalName',
  'company.tagline',
  'company.location',
  'company.industry',
  'company.description',
  'company.founded',
  'company.team',
  'company.contactEmail',
  'positioning.category',
  'positioning.oneLiner',
  'positioning.problem',
  'positioning.solution',
  'positioning.outcomes',
  'positioning.whoItsFor',
  'positioning.whoItsNotFor',
  'icp.companySize',
  'icp.qualificationNotes',
  'commercial.pricing',
  'commercial.packaging',
  'commercial.typicalDeal',
  'commercial.salesCycle',
  'commercial.timeToValue',
  'commercial.calendarLink',
  'product.howItWorks',
  'product.capabilities',
  'product.useCases',
  'product.integrations',
  'product.proof',
  'product.differentiator',
  'product.limitations',
  'product.security',
  'voice.tone',
  'voice.objections',
  'voice.forbiddenClaims',
  'voice.inGroupRule',
  'playbook.firstDmApproach',
  'playbook.handoffWhen',
  'playbook.successLooksLike',
] as const

export const LIST_NOTE_FIELDS = [
  'company.markets',
  'company.competitors',
  'company.socials',
  'positioning.exampleClients',
  'icp.industries',
  'icp.decisionMakers',
  'icp.geographies',
  'icp.jobsToBeDone',
  'icp.painTriggers',
  'icp.currentAlternatives',
  'icp.exclusions',
  'voice.languages',
  'voice.doSay',
  'voice.dontSay',
  'playbook.qualifyingQuestions',
  'playbook.neverDo',
] as const

export type StringNoteField = (typeof STRING_NOTE_FIELDS)[number]
export type ListNoteField = (typeof LIST_NOTE_FIELDS)[number]

type NestedRecord = Record<string, unknown>

function setPath(docs: ProjectDocs, path: string, value: unknown): ProjectDocs {
  const [head, tail] = path.split('.')
  if (!head || !tail) return docs
  const parent = docs[head as keyof ProjectDocs]
  if (typeof parent !== 'object' || parent === null) return docs
  return {
    ...docs,
    [head]: {
      ...(parent as NestedRecord),
      [tail]: value,
    },
    extractedAt: nowIso(),
  }
}

export function applyStringNote(
  docs: ProjectDocs,
  field: StringNoteField,
  value: string,
  source: 'ai' | 'crawl' = 'ai',
): ProjectDocs {
  const trimmed = value.trim()
  if (!trimmed) return docs
  return setPath(docs, field, filled(trimmed, source))
}

export function applyListNote(docs: ProjectDocs, field: ListNoteField, values: string[]): ProjectDocs {
  const next = values.map((item) => item.trim()).filter((item) => item.length > 0)
  if (next.length === 0) return docs
  const [head, tail] = field.split('.')
  if (!head || !tail) return docs
  const parent = docs[head as keyof ProjectDocs]
  if (typeof parent !== 'object' || parent === null) return docs
  const current = (parent as NestedRecord)[tail]
  const merged = [...(Array.isArray(current) ? current : []), ...next].filter(
    (item, index, all) => typeof item === 'string' && all.indexOf(item) === index,
  )
  return setPath(docs, field, merged.slice(0, 12))
}

export function applyFaqNote(
  docs: ProjectDocs,
  item: { question: string; answer: string },
): ProjectDocs {
  const question = item.question.trim()
  const answer = item.answer.trim()
  if (!question || !answer) return docs
  if (docs.faq.some((faq) => faq.question === question)) return docs
  return { ...docs, faq: [...docs.faq, { question, answer }].slice(0, 10), extractedAt: nowIso() }
}

export function emptyStringFields(docs: ProjectDocs): StringNoteField[] {
  return STRING_NOTE_FIELDS.filter((field) => {
    const [head, tail] = field.split('.')
    if (!head || !tail) return false
    const parent = docs[head as keyof ProjectDocs]
    if (typeof parent !== 'object' || parent === null) return false
    const current = (parent as NestedRecord)[tail]
    if (typeof current !== 'object' || current === null || !('value' in current)) return false
    return typeof current.value !== 'string' || current.value.trim().length === 0
  })
}

import { listReadyProjectVideos, projectVideosBriefLines } from '@/lib/docs/project-videos'
import type { ProjectDocs } from '@/lib/schemas'

/** Lean brief for evaluate / tight contexts — positioning + voice + playbook neverDo. */
export function projectBriefCompact(docs: ProjectDocs): string {
  const readyVideos = listReadyProjectVideos(docs)
  const lines = [
    docs.company.name.value ? `Brand: ${docs.company.name.value}` : '',
    docs.positioning.oneLiner.value ? `Offer: ${docs.positioning.oneLiner.value}` : '',
    docs.positioning.problem.value ? `Customer problem: ${docs.positioning.problem.value}` : '',
    docs.positioning.solution.value ? `Solution: ${docs.positioning.solution.value}` : '',
    docs.positioning.whoItsFor.value ? `Who it's for: ${docs.positioning.whoItsFor.value}` : '',
    docs.positioning.whoItsNotFor.value
      ? `Who it's not for: ${docs.positioning.whoItsNotFor.value}`
      : '',
    docs.icp.painTriggers.length > 0 ? `Pain triggers: ${docs.icp.painTriggers.join(', ')}` : '',
    docs.icp.exclusions.length > 0 ? `Do not reach: ${docs.icp.exclusions.join(', ')}` : '',
    docs.voice.tone.value ? `Tone: ${docs.voice.tone.value}` : '',
    docs.voice.doSay.length > 0 ? `Do say: ${docs.voice.doSay.slice(0, 6).join('; ')}` : '',
    docs.voice.dontSay.length > 0 ? `Never say: ${docs.voice.dontSay.slice(0, 6).join('; ')}` : '',
    docs.playbook.neverDo.length > 0
      ? `Playbook never: ${docs.playbook.neverDo.slice(0, 8).join('; ')}`
      : '',
    docs.commercial.calendarLink.value
      ? `Booking (reply-stage only): ${docs.commercial.calendarLink.value}`
      : '',
    readyVideos.length > 0
      ? `Outreach videos ready (not first cold DM): ${readyVideos.map((row) => row.title).join(', ')}`
      : '',
  ]
  return lines.filter((line) => line.length > 0).join('\n')
}

export function projectBrief(docs: ProjectDocs): string {
  const lines = [
    `Brand: ${docs.company.name.value}`,
    docs.company.legalName.value ? `Legal name: ${docs.company.legalName.value}` : '',
    docs.company.tagline.value ? `Tagline: ${docs.company.tagline.value}` : '',
    `Website: ${docs.company.website.value}`,
    docs.company.location.value ? `HQ: ${docs.company.location.value}` : '',
    docs.company.founded.value ? `Founded: ${docs.company.founded.value}` : '',
    docs.company.markets.length > 0 ? `Markets: ${docs.company.markets.join(', ')}` : '',
    docs.company.industry.value ? `Industry: ${docs.company.industry.value}` : '',
    docs.company.description.value ? `About: ${docs.company.description.value}` : '',
    docs.company.team.value ? `Team: ${docs.company.team.value}` : '',
    docs.company.contactEmail.value ? `Contact: ${docs.company.contactEmail.value}` : '',
    docs.company.socials.length > 0 ? `Socials: ${docs.company.socials.join(', ')}` : '',
    docs.positioning.category.value ? `Category: ${docs.positioning.category.value}` : '',
    docs.positioning.oneLiner.value ? `Offer: ${docs.positioning.oneLiner.value}` : '',
    docs.positioning.problem.value ? `Customer problem: ${docs.positioning.problem.value}` : '',
    docs.positioning.solution.value ? `Solution: ${docs.positioning.solution.value}` : '',
    docs.positioning.outcomes.value ? `Outcomes: ${docs.positioning.outcomes.value}` : '',
    docs.positioning.whoItsFor.value ? `Who it's for: ${docs.positioning.whoItsFor.value}` : '',
    docs.positioning.whoItsNotFor.value ? `Who it's not for: ${docs.positioning.whoItsNotFor.value}` : '',
    docs.positioning.exampleClients.length > 0
      ? `Example clients: ${docs.positioning.exampleClients.join(', ')}`
      : '',
    docs.icp.industries.length > 0 ? `ICP industries: ${docs.icp.industries.join(', ')}` : '',
    docs.icp.companySize.value ? `Company size: ${docs.icp.companySize.value}` : '',
    docs.icp.decisionMakers.length > 0 ? `Buyers: ${docs.icp.decisionMakers.join(', ')}` : '',
    docs.icp.geographies.length > 0 ? `Geographies: ${docs.icp.geographies.join(', ')}` : '',
    docs.icp.jobsToBeDone.length > 0 ? `Jobs to be done: ${docs.icp.jobsToBeDone.join(', ')}` : '',
    docs.icp.painTriggers.length > 0 ? `Pain triggers: ${docs.icp.painTriggers.join(', ')}` : '',
    docs.icp.currentAlternatives.length > 0
      ? `They currently use: ${docs.icp.currentAlternatives.join(', ')}`
      : '',
    docs.icp.qualificationNotes.value ? `Qualify if: ${docs.icp.qualificationNotes.value}` : '',
    docs.icp.exclusions.length > 0 ? `Do not reach: ${docs.icp.exclusions.join(', ')}` : '',
    docs.commercial.pricing.value ? `Pricing: ${docs.commercial.pricing.value}` : '',
    docs.commercial.packaging.value ? `Packaging: ${docs.commercial.packaging.value}` : '',
    docs.commercial.typicalDeal.value ? `Typical deal: ${docs.commercial.typicalDeal.value}` : '',
    docs.commercial.salesCycle.value ? `Sales cycle: ${docs.commercial.salesCycle.value}` : '',
    docs.commercial.timeToValue.value ? `Time to value: ${docs.commercial.timeToValue.value}` : '',
    docs.commercial.calendarLink.value ? `Booking: ${docs.commercial.calendarLink.value}` : '',
    ...projectVideosBriefLines(docs),
    docs.product.howItWorks.value ? `How it works: ${docs.product.howItWorks.value}` : '',
    docs.product.capabilities.value ? `Capabilities: ${docs.product.capabilities.value}` : '',
    docs.product.useCases.value ? `Use cases: ${docs.product.useCases.value}` : '',
    docs.product.integrations.value ? `Integrations: ${docs.product.integrations.value}` : '',
    docs.product.proof.value ? `Proof: ${docs.product.proof.value}` : '',
    docs.product.proofClaims?.length
      ? `Proof claims: ${docs.product.proofClaims
          .map((row) => `[${row.status}] ${row.claim}`)
          .join('; ')}`
      : '',
    docs.product.differentiator.value ? `Why us: ${docs.product.differentiator.value}` : '',
    docs.product.limitations.value ? `Limitations: ${docs.product.limitations.value}` : '',
    docs.product.security.value ? `Security: ${docs.product.security.value}` : '',
    docs.voice.tone.value ? `Tone: ${docs.voice.tone.value}` : '',
    docs.voice.languages.length > 0 ? `Languages: ${docs.voice.languages.join(', ')}` : '',
    docs.voice.objections.value ? `Objections: ${docs.voice.objections.value}` : '',
    docs.voice.forbiddenClaims.value ? `Never claim: ${docs.voice.forbiddenClaims.value}` : '',
    docs.voice.doSay.length > 0 ? `Do say: ${docs.voice.doSay.join('; ')}` : '',
    docs.voice.dontSay.length > 0 ? `Never say: ${docs.voice.dontSay.join('; ')}` : '',
    docs.voice.inGroupRule.value ? `In-group rule: ${docs.voice.inGroupRule.value}` : '',
    docs.voice.insightHook?.value
      ? `Insight hook: ${docs.voice.insightHook.value}`
      : '',
    docs.playbook.firstDmApproach.value ? `First DM: ${docs.playbook.firstDmApproach.value}` : '',
    docs.playbook.qualifyingQuestions.length > 0
      ? `Qualifying questions: ${docs.playbook.qualifyingQuestions.join('; ')}`
      : '',
    docs.playbook.handoffWhen.value ? `Handoff when: ${docs.playbook.handoffWhen.value}` : '',
    docs.playbook.successLooksLike.value ? `Success: ${docs.playbook.successLooksLike.value}` : '',
    docs.playbook.neverDo.length > 0 ? `Playbook never: ${docs.playbook.neverDo.join('; ')}` : '',
    docs.playbook.softChallengerEnabled
      ? 'Soft Challenger: enabled (use insight hook softly — never hard take-control)'
      : '',
    docs.company.competitors.length > 0 ? `Competitors: ${docs.company.competitors.join(', ')}` : '',
    ...docs.faq.map((item) => `FAQ — ${item.question}: ${item.answer}`),
  ]
  return lines.filter((line) => line.length > 0).join('\n')
}

export function docsSearchIndex(docs: ProjectDocs): Array<{ title: string; excerpt: string }> {
  return [
    { title: 'Company', excerpt: docs.company.description.value },
    { title: 'Team', excerpt: docs.company.team.value },
    { title: 'Category', excerpt: docs.positioning.category.value },
    { title: 'Offer', excerpt: docs.positioning.oneLiner.value },
    { title: 'Problem', excerpt: docs.positioning.problem.value },
    { title: 'Solution', excerpt: docs.positioning.solution.value },
    { title: 'Outcomes', excerpt: docs.positioning.outcomes.value },
    { title: 'Who it is for', excerpt: docs.positioning.whoItsFor.value },
    { title: 'Who it is not for', excerpt: docs.positioning.whoItsNotFor.value },
    { title: 'Pricing', excerpt: docs.commercial.pricing.value },
    { title: 'Packaging', excerpt: docs.commercial.packaging.value },
    { title: 'How it works', excerpt: docs.product.howItWorks.value },
    { title: 'Capabilities', excerpt: docs.product.capabilities.value },
    { title: 'Use cases', excerpt: docs.product.useCases.value },
    { title: 'Integrations', excerpt: docs.product.integrations.value },
    { title: 'Proof', excerpt: docs.product.proof.value },
    { title: 'Differentiator', excerpt: docs.product.differentiator.value },
    { title: 'Limitations', excerpt: docs.product.limitations.value },
    { title: 'Objections', excerpt: docs.voice.objections.value },
    { title: 'Forbidden claims', excerpt: docs.voice.forbiddenClaims.value },
    { title: 'Tone', excerpt: docs.voice.tone.value },
    { title: 'In-group rule', excerpt: docs.voice.inGroupRule.value },
    { title: 'First DM', excerpt: docs.playbook.firstDmApproach.value },
    { title: 'Handoff', excerpt: docs.playbook.handoffWhen.value },
    { title: 'ICP pains', excerpt: docs.icp.painTriggers.join(', ') },
    { title: 'ICP industries', excerpt: docs.icp.industries.join(', ') },
    { title: 'ICP geographies', excerpt: docs.icp.geographies.join(', ') },
    { title: 'Decision makers', excerpt: docs.icp.decisionMakers.join(', ') },
    { title: 'Jobs to be done', excerpt: docs.icp.jobsToBeDone.join(', ') },
    { title: 'Current alternatives', excerpt: docs.icp.currentAlternatives.join(', ') },
    { title: 'Exclusions', excerpt: docs.icp.exclusions.join(', ') },
    { title: 'Qualify', excerpt: docs.icp.qualificationNotes.value },
    { title: 'Playbook never', excerpt: docs.playbook.neverDo.join('; ') },
    { title: 'Success looks like', excerpt: docs.playbook.successLooksLike.value },
    { title: 'Qualifying questions', excerpt: docs.playbook.qualifyingQuestions.join('; ') },
    { title: 'Do say', excerpt: docs.voice.doSay.join('; ') },
    { title: 'Dont say', excerpt: docs.voice.dontSay.join('; ') },
    { title: 'Insight hook', excerpt: docs.voice.insightHook?.value ?? '' },
    {
      title: 'Proof claims',
      excerpt: (docs.product.proofClaims ?? [])
        .map((row) => `[${row.status}] ${row.claim}`)
        .join('; '),
    },
    { title: 'Markets', excerpt: docs.company.markets.join(', ') },
    { title: 'Competitors', excerpt: docs.company.competitors.join(', ') },
    ...docs.faq.map((item) => ({ title: `FAQ: ${item.question}`, excerpt: item.answer })),
    ...docs.documents.map((doc) => ({ title: doc.title, excerpt: doc.summary })),
    ...listReadyProjectVideos(docs).map((row) => ({
      title: `Video: ${row.title}`,
      excerpt: [row.description, row.whenToUse ? `When: ${row.whenToUse}` : '', row.url]
        .filter(Boolean)
        .join(' · '),
    })),
  ].filter((item) => item.excerpt.trim().length > 0)
}

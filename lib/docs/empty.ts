import { emptyProjectMedia } from '@/lib/docs/project-videos'
import type { FilledField, ProjectDocs } from '@/lib/schemas'

export function filled(value: string, source: FilledField['source'] = 'ai'): FilledField {
  return { value, source }
}

export function emptyProjectDocs(websiteUrl: string): ProjectDocs {
  return {
    company: {
      name: filled('', 'crawl'),
      legalName: filled('', 'crawl'),
      tagline: filled('', 'crawl'),
      website: filled(websiteUrl, 'crawl'),
      location: filled('', 'crawl'),
      markets: [],
      industry: filled('', 'crawl'),
      description: filled('', 'crawl'),
      competitors: [],
      founded: filled('', 'crawl'),
      team: filled('', 'ai'),
      contactEmail: filled('', 'crawl'),
      socials: [],
    },
    positioning: {
      category: filled('', 'ai'),
      oneLiner: filled('', 'ai'),
      problem: filled('', 'ai'),
      solution: filled('', 'ai'),
      outcomes: filled('', 'ai'),
      whoItsFor: filled('', 'ai'),
      whoItsNotFor: filled('', 'ai'),
      exampleClients: [],
    },
    icp: {
      industries: [],
      companySize: filled('', 'ai'),
      decisionMakers: [],
      geographies: [],
      jobsToBeDone: [],
      painTriggers: [],
      currentAlternatives: [],
      qualificationNotes: filled('', 'ai'),
      exclusions: [],
    },
    commercial: {
      pricing: filled('', 'ai'),
      packaging: filled('', 'ai'),
      typicalDeal: filled('', 'ai'),
      salesCycle: filled('', 'ai'),
      timeToValue: filled('', 'ai'),
      calendarLink: filled('', 'ai'),
    },
    product: {
      howItWorks: filled('', 'ai'),
      capabilities: filled('', 'ai'),
      useCases: filled('', 'ai'),
      integrations: filled('', 'ai'),
      proof: filled('', 'ai'),
      differentiator: filled('', 'ai'),
      limitations: filled('', 'ai'),
      security: filled('', 'ai'),
      proofClaims: [],
    },
    voice: {
      tone: filled('', 'ai'),
      languages: [],
      objections: filled('', 'ai'),
      forbiddenClaims: filled('', 'ai'),
      doSay: [],
      // Filled by synthesis per product — do not seed generic “Book a demo” bans.
      dontSay: [],
      inGroupRule: filled(
        'Never send anything in the group — no intros, replies, or pitches. Listen only. Outreach is 1:1 after a real pain signal.',
        'ai',
      ),
      insightHook: filled('', 'ai'),
    },
    playbook: {
      firstDmApproach: filled('', 'ai'),
      qualifyingQuestions: [],
      handoffWhen: filled('', 'ai'),
      successLooksLike: filled('', 'ai'),
      // Universal traps stay empty here; synthesis adds product-specific never-dos + group rules.
      neverDo: [],
      softChallengerEnabled: false,
    },
    faq: [],
    documents: [],
    media: emptyProjectMedia(),
    sourceUrl: websiteUrl,
  }
}

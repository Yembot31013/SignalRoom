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
    },
    voice: {
      tone: filled('Direct, helpful, never salesy in-group.', 'ai'),
      languages: [],
      objections: filled('', 'ai'),
      forbiddenClaims: filled('', 'ai'),
      doSay: [],
      dontSay: ['Buy now', 'Limited time offer', 'Book a demo'],
      inGroupRule: filled(
        'Never send anything in the group — no intros, replies, or pitches. Listen only. Outreach is 1:1 after a real pain signal.',
        'ai',
      ),
    },
    playbook: {
      firstDmApproach: filled(
        'Reference the specific pain they posted. Ask one clarifying question. Do not send a calendar link until they ask for next steps.',
        'ai',
      ),
      qualifyingQuestions: [],
      handoffWhen: filled(
        'They named a concrete operational pain, fit the ICP, and asked how you work or what it costs.',
        'ai',
      ),
      successLooksLike: filled('', 'ai'),
      neverDo: [
        'Post or reply in the group',
        'Mass-message the member list',
        'Pretend to be a customer',
      ],
    },
    faq: [],
    documents: [],
    sourceUrl: websiteUrl,
  }
}

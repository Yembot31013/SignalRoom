import type { TargetingScope } from '@/lib/schemas'

/**
 * Best-default listener purpose from the workspace ICP.
 * Structured so purpose-overlay can extract positive / exclusion chips.
 */
export function buildDefaultListenerPurpose(scope: TargetingScope | null | undefined): string {
  // Prefer real commercial buyers — skip admin/staff noise (avoidAdmins is on by default).
  const buyers = cleanList(scope?.decisionMakers?.selected, 8).filter((item) => !isWeakBuyer(item))
  const pains = cleanList(scope?.painTriggers?.selected, 4)
  const exclusions = cleanList(scope?.negativeExclusions?.selected, 4)
  const geo = cleanList(scope?.geography?.selected, 3)
  const problem = clampSentence(scope?.customerProblem?.trim() || '', 180)
  const offer = clampSentence(scope?.offer?.trim() || '', 140)

  const who =
    buyers.length > 0
      ? buyers.slice(0, 3).join(', ')
      : 'owners, operators, and decision-makers'

  const where = geo.length > 0 ? ` in ${geo.join(', ')}` : ''

  const painLine =
    pains.length > 0
      ? pains.map((item) => lowerFirst(item)).join('; ')
      : 'manual workflows, weak visibility, or slow follow-through'

  const opener = [
    `Hunt two kinds of people${where}: (1) ${who} with clear ownership over the problem this project solves; (2) people actively asking for help around that problem and likely open to a 1:1 follow-up.`,
    problem ? `Context: ${problem}` : '',
    offer ? `We help with: ${offer}` : '',
    pains.length > 0 ? `Common pains to listen for: ${painLine}.` : '',
  ]
    .filter(Boolean)
    .join(' ')

  const prioritize = uniqueLines([
    ...buyers.slice(0, 3).map((buyer) => `${buyer} with active ownership and decision authority`),
    'People describing the exact pain this project solves, especially when they mention urgency or repeat friction',
    'Warm DM threads where there is already context, trust, or a clear follow-up angle',
    'People asking for practical next steps, comparisons, pricing, or implementation detail',
    ...pains.slice(0, 2).map((pain) => `Anyone citing ${lowerFirst(pain)}`),
  ]).slice(0, 6)

  const exclude = uniqueLines([
    ...exclusions,
    'One-off chat noise with no business-fit angle',
    'Admins, bots, and promo accounts',
  ]).slice(0, 5)

  return [
    opener,
    '',
    'Prioritize:',
    ...prioritize.map((line) => `- ${line}`),
    '',
    'Warm follow-ups & referrals:',
    '- If we already DMed someone and they replied, continue from their latest context instead of restarting the pitch.',
    '- If they share a useful contact/referral, thank them and qualify that contact before opening a new thread.',
    '- Before opening a new thread: resolveContact. If new, openReferralLead. Never invent numbers or duplicate scheduled/sent people.',
    '',
    'Important exclusions:',
    ...exclude.map((line) => `- ${line}`),
  ].join('\n')
}

function cleanList(values: string[] | undefined, max: number): string[] {
  if (!values?.length) return []
  return uniqueLines(values.map((value) => value.replace(/\s+/g, ' ').trim()).filter(Boolean)).slice(
    0,
    max,
  )
}

function uniqueLines(values: string[]): string[] {
  const seen = new Set<string>()
  const out: string[] = []
  for (const value of values) {
    const key = value.toLowerCase()
    if (!value || seen.has(key)) continue
    seen.add(key)
    out.push(value)
  }
  return out
}

function clampSentence(value: string, max: number): string {
  const cleaned = value.replace(/\s+/g, ' ').trim()
  if (!cleaned) return ''
  if (cleaned.length <= max) return cleaned
  return `${cleaned.slice(0, max - 1).trim()}…`
}

function lowerFirst(value: string): string {
  if (!value) return value
  return value.charAt(0).toLowerCase() + value.slice(1)
}

function isWeakBuyer(value: string): boolean {
  return /^(admins?|staff|members?|users?)$/i.test(value.trim())
}

import { phaseFromState, type DeedPhase } from '@/lib/agent/deeds'

export type DeedFactIcon =
  | 'users'
  | 'messages'
  | 'pulse'
  | 'user'
  | 'file'
  | 'search'
  | 'send'
  | 'info'
  | 'calendar'
  | 'shield'
  | 'spark'
  | 'link'

export type DeedFact = {
  icon: DeedFactIcon
  label: string
  value: string
}

export type DeedListItem = {
  title: string
  body?: string
  meta?: string
}

export type DeedDetailSection = {
  title: string
  items: DeedListItem[]
}

export type DeedDetailView = {
  title: string
  subtitle: string
  phase: DeedPhase
  statusLabel: string
  why?: string
  facts: DeedFact[]
  note?: string
  sections: DeedDetailSection[]
}

const TOOL_TITLES: Record<string, { title: string; subtitle: string }> = {
  listListenerPulse: {
    title: 'Roster pulse',
    subtitle: 'Live members and captured group messages',
  },
  getGroupInfo: {
    title: 'Group info',
    subtitle: 'Name, description, and size from the channel',
  },
  getMemberProfile: {
    title: 'Member profile',
    subtitle: 'Display name, about, and contact details',
  },
  searchProjectDocs: {
    title: 'Project docs',
    subtitle: 'Matches from your workspace brief',
  },
  listArtifacts: {
    title: 'Attachments',
    subtitle: 'Exports and files on this listener',
  },
  readArtifact: {
    title: 'Attachment',
    subtitle: 'Text pulled from an uploaded file',
  },
  draftOutreach: {
    title: 'Outreach draft',
    subtitle: 'Proposed 1:1 first message',
  },
  searchMembers: {
    title: 'Roster search',
    subtitle: 'Filtered members from this listener',
  },
  searchGroupMessages: {
    title: 'Group message search',
    subtitle: 'Bounded keyword hits (archive / roster / live)',
  },
  syncListenerArchive: {
    title: 'Archive sync',
    subtitle: 'Strategic Telegram backfill or forward catch-up',
  },
  ensureArchiveMember: {
    title: 'Promote from archive',
    subtitle: 'Lean roster card from durable message history',
  },
  getMemberHistory: {
    title: 'Member history',
    subtitle: 'Stored group messages and mind fields',
  },
  evaluateMember: {
    title: 'Member evaluated',
    subtitle: 'Holistic mind judgment for one person',
  },
  evaluateMembers: {
    title: 'Bulk evaluate',
    subtitle: 'Several members judged in one pass',
  },
  addToMind: {
    title: 'Added to Mind',
    subtitle: 'Now visible on AI Mind & Insights',
  },
  removeFromMind: {
    title: 'Removed from Mind',
    subtitle: 'Hidden from the Mind tab',
  },
  updateMemberMind: {
    title: 'Mind note updated',
    subtitle: 'Thought or draft edited without sending',
  },
  proposeLead: {
    title: 'Lead proposed',
    subtitle: 'Pending operator approval before first DM',
  },
  resolveContact: {
    title: 'Contact resolved',
    subtitle: 'Lead / schedule / already-sent check',
  },
  openReferralLead: {
    title: 'Referral thread',
    subtitle: 'Shared contact opened or deduped',
  },
  ingestChatExport: {
    title: 'Chat export ingested',
    subtitle: 'Durable archive + lean roster patches',
  },
  runInRoomSearchWave: {
    title: 'In-room search wave',
    subtitle: 'Multi-angle archive search → ranked speakers',
  },
  startBackgroundHunt: {
    title: 'Background hunt',
    subtitle: 'Queued keyword wave → evaluate → Mind fill',
  },
  getHuntStatus: {
    title: 'Hunt status',
    subtitle: 'Progress of the background Mind hunt',
  },
  cancelHunt: {
    title: 'Hunt cancelled',
    subtitle: 'Stopped the background Mind hunt',
  },
  listScheduledSends: {
    title: 'Outbound schedule',
    subtitle: 'Queued / in-window 1:1 sends for this listener',
  },
  editScheduledSend: {
    title: 'Edit scheduled send',
    subtitle: 'Change queued DM body or send time',
  },
  cancelScheduledSend: {
    title: 'Cancel scheduled send',
    subtitle: 'Stop a queued outbound DM',
  },
  storeLearning: {
    title: 'Learning saved',
    subtitle: 'Durable operator correction for future judgments',
  },
  listLearnings: {
    title: 'Learnings',
    subtitle: 'Workspace + listener brain',
  },
  recallLearnings: {
    title: 'Memory recall',
    subtitle: 'Semantic search over the workspace cerebrum',
  },
  updateLearning: {
    title: 'Learning updated',
    subtitle: 'Edited a durable rule',
  },
  archiveLearning: {
    title: 'Learning archived',
    subtitle: 'Removed from the active brain',
  },
  listListenerInbox: {
    title: 'Listener inbox',
    subtitle: 'Threads created from this listener',
  },
  getInboxThread: {
    title: 'Inbox thread',
    subtitle: 'Messages and strategy for one lead',
  },
  setThreadStrategy: {
    title: 'Thread strategy',
    subtitle: 'Context for inbox reply drafts',
  },
}

export function buildDeedDetailView(params: {
  toolName: string
  state: string
  input?: unknown
  output?: unknown
}): DeedDetailView {
  const phase = phaseFromState(params.state)
  const meta = TOOL_TITLES[params.toolName] ?? {
    title: humanizeToolName(params.toolName),
    subtitle: 'What the agent checked',
  }
  const input = asRecord(params.input)
  const output = asRecord(params.output)
  const why = stringField(input, 'reason') || stringField(input, 'query')

  const specialized = specialize(params.toolName, input, output, phase)
  return {
    title: meta.title,
    subtitle: meta.subtitle,
    phase,
    statusLabel:
      phase === 'running' ? 'In progress' : phase === 'error' ? 'Needs attention' : 'Completed',
    why: why || undefined,
    facts: specialized.facts,
    note: specialized.note,
    sections: specialized.sections,
  }
}

function specialize(
  toolName: string,
  input: Record<string, unknown>,
  output: Record<string, unknown>,
  phase: DeedPhase,
): Pick<DeedDetailView, 'facts' | 'note' | 'sections'> {
  switch (toolName) {
    case 'listListenerPulse':
      return pulseDetail(output)
    case 'searchMembers':
      return searchMembersDetail(input, output)
    case 'searchGroupMessages':
      return {
        facts: compactFacts([
          fact('search', 'Query', stringField(input, 'query')),
          fact('messages', 'Hits', numberField(output, 'totalHits')),
          fact('shield', 'Rate limit', output.redFlag === true ? 'yes' : undefined),
        ]),
        note: stringField(output, 'note'),
        sections: [],
      }
    case 'evaluateMembers':
      return evaluateMembersDetail(output)
    case 'getGroupInfo':
      return groupInfoDetail(output)
    case 'getMemberProfile':
      return memberProfileDetail(output)
    case 'searchProjectDocs':
      return searchDocsDetail(input, output)
    case 'listArtifacts':
      return listArtifactsDetail(output)
    case 'readArtifact':
      return readArtifactDetail(output)
    case 'draftOutreach':
      return draftOutreachDetail(input, output)
    default:
      return genericDetail(input, output, phase)
  }
}

function searchMembersDetail(
  input: Record<string, unknown>,
  output: Record<string, unknown>,
): Pick<DeedDetailView, 'facts' | 'note' | 'sections'> {
  const members = arrayField(output, 'members')
  return {
    facts: compactFacts([
      fact('search', 'Query', stringField(input, 'query')),
      fact('users', 'Matched', numberField(output, 'totalMatched')),
      fact('users', 'Shown', members.length),
    ]),
    note: undefined,
    sections:
      members.length > 0
        ? [
            {
              title: 'Matches',
              items: members.slice(0, 10).map((row) => {
                const item = asRecord(row)
                return {
                  title: stringField(item, 'name') || stringField(item, 'handle') || 'Member',
                  body: stringField(item, 'lastSnippet'),
                  meta: [
                    stringField(item, 'status'),
                    numberField(item, 'messagesCount') != null
                      ? `${numberField(item, 'messagesCount')} msgs`
                      : '',
                    item.inMind === true ? 'In Mind' : '',
                    item.needsMindReview === true ? 'Needs review' : '',
                  ]
                    .filter(Boolean)
                    .join(' · '),
                }
              }),
            },
          ]
        : [],
  }
}

function evaluateMembersDetail(
  output: Record<string, unknown>,
): Pick<DeedDetailView, 'facts' | 'note' | 'sections'> {
  const results = arrayField(output, 'results')
  return {
    facts: compactFacts([
      fact('spark', 'Evaluated', numberField(output, 'evaluated')),
      fact('shield', 'Skipped', numberField(output, 'skipped')),
    ]),
    note: undefined,
    sections:
      results.length > 0
        ? [
            {
              title: 'Results',
              items: results.slice(0, 12).map((row) => {
                const item = asRecord(row)
                return {
                  title: stringField(item, 'name') || stringField(item, 'memberId') || 'Member',
                  body: stringField(item, 'aiMindThought'),
                  meta: stringField(item, 'status'),
                }
              }),
            },
          ]
        : [],
  }
}

function pulseDetail(output: Record<string, unknown>): Pick<DeedDetailView, 'facts' | 'note' | 'sections'> {
  const snippets = arrayField(output, 'recentSnippets')
  return {
    facts: compactFacts([
      fact('users', 'Members', numberField(output, 'memberCount')),
      fact('messages', 'Messages captured', numberField(output, 'messagesTotal')),
      fact('pulse', 'Speaking', numberField(output, 'speakingCount')),
      fact('spark', 'High intent', numberField(output, 'highIntentCount')),
      fact('shield', 'Excluded', numberField(output, 'excludedCount')),
      fact('file', 'Attachments', numberField(output, 'artifactCount')),
    ]),
    note: stringField(output, 'note'),
    sections:
      snippets.length > 0
        ? [
            {
              title: 'Recent voices',
              items: snippets.slice(0, 6).map((row) => {
                const item = asRecord(row)
                return {
                  title: stringField(item, 'name') || stringField(item, 'handle') || 'Member',
                  body: stringField(item, 'snippet'),
                  meta: [
                    stringField(item, 'status'),
                    numberField(item, 'messagesCount') != null
                      ? `${numberField(item, 'messagesCount')} msgs`
                      : '',
                  ]
                    .filter(Boolean)
                    .join(' · '),
                }
              }),
            },
          ]
        : [],
  }
}

function groupInfoDetail(output: Record<string, unknown>): Pick<DeedDetailView, 'facts' | 'note' | 'sections'> {
  const found = output.found === true
  const description = stringField(output, 'description')
  return {
    facts: compactFacts([
      fact('info', 'Group', found ? stringField(output, 'name') || 'Found' : 'Not found'),
      fact('users', 'Members', numberField(output, 'memberCount')),
      fact('calendar', 'Created', formatDate(stringField(output, 'createdAt'))),
      fact('user', 'Owner', friendlyHandle(stringField(output, 'owner'))),
    ]),
    note: stringField(output, 'note'),
    sections: description
      ? [{ title: 'Description', items: [{ title: description }] }]
      : [],
  }
}

function memberProfileDetail(
  output: Record<string, unknown>,
): Pick<DeedDetailView, 'facts' | 'note' | 'sections'> {
  const about = stringField(output, 'about')
  return {
    facts: compactFacts([
      fact('user', 'Name', stringField(output, 'name')),
      fact('link', 'Handle', friendlyHandle(stringField(output, 'handle'))),
      fact('pulse', 'Status', stringField(output, 'status')),
      fact('info', 'Found', output.found === false ? 'No' : output.found === true ? 'Yes' : undefined),
    ]),
    note: stringField(output, 'note'),
    sections: about ? [{ title: 'About', items: [{ title: about }] }] : [],
  }
}

function searchDocsDetail(
  input: Record<string, unknown>,
  output: Record<string, unknown>,
): Pick<DeedDetailView, 'facts' | 'note' | 'sections'> {
  const hits = arrayField(output, 'hits')
  return {
    facts: compactFacts([
      fact('search', 'Looked for', stringField(input, 'query')),
      fact('file', 'Matches', hits.length),
    ]),
    note: undefined,
    sections:
      hits.length > 0
        ? [
            {
              title: 'Matches',
              items: hits.slice(0, 8).map((row) => {
                const item = asRecord(row)
                return {
                  title: stringField(item, 'title') || 'Doc',
                  body: stringField(item, 'excerpt'),
                }
              }),
            },
          ]
        : [],
  }
}

function listArtifactsDetail(
  output: Record<string, unknown>,
): Pick<DeedDetailView, 'facts' | 'note' | 'sections'> {
  const artifacts = arrayField(output, 'artifacts')
  return {
    facts: compactFacts([fact('file', 'Files', artifacts.length)]),
    note: artifacts.length === 0 ? 'No attachments on this listener yet.' : undefined,
    sections:
      artifacts.length > 0
        ? [
            {
              title: 'Files',
              items: artifacts.slice(0, 12).map((row) => {
                const item = asRecord(row)
                return {
                  title: stringField(item, 'name') || 'File',
                  body: stringField(item, 'textPreview'),
                  meta: stringField(item, 'kind'),
                }
              }),
            },
          ]
        : [],
  }
}

function readArtifactDetail(
  output: Record<string, unknown>,
): Pick<DeedDetailView, 'facts' | 'note' | 'sections'> {
  const text = stringField(output, 'text')
  return {
    facts: compactFacts([
      fact('file', 'File', stringField(output, 'name')),
      fact('info', 'Type', stringField(output, 'kind') || stringField(output, 'contentType')),
      fact('info', 'Found', output.found === false ? 'No' : output.found === true ? 'Yes' : undefined),
    ]),
    note: stringField(output, 'note'),
    sections: text
      ? [
          {
            title: 'Preview',
            items: [{ title: text.length > 600 ? `${text.slice(0, 600).trim()}…` : text }],
          },
        ]
      : [],
  }
}

function draftOutreachDetail(
  input: Record<string, unknown>,
  output: Record<string, unknown>,
): Pick<DeedDetailView, 'facts' | 'note' | 'sections'> {
  const blocked = output.blocked === true
  const draft = stringField(output, 'draft')
  const reasons = arrayField(output, 'reasons')
    .map((row) => (typeof row === 'string' ? row : ''))
    .filter(Boolean)
  const stage = stringField(output, 'stage') || stringField(input, 'stage')
  return {
    facts: compactFacts([
      fact('user', 'For', stringField(input, 'memberName')),
      fact('spark', 'Pain cited', stringField(input, 'pain')),
      fact('info', 'Stage', stage),
      fact('send', 'Status', blocked ? 'Blocked' : draft ? 'Ready' : 'Empty'),
    ]),
    note: reasons.length > 0 ? reasons.join(' · ') : undefined,
    sections: draft
      ? [{ title: 'Draft', items: [{ title: draft }] }]
      : [],
  }
}

function genericDetail(
  input: Record<string, unknown>,
  output: Record<string, unknown>,
  phase: DeedPhase,
): Pick<DeedDetailView, 'facts' | 'note' | 'sections'> {
  const facts = compactFacts([
    ...Object.entries(input)
      .slice(0, 4)
      .map(([key, value]) => fact('info', humanizeToolName(key), friendlyValue(value))),
    ...Object.entries(output)
      .filter(([key]) => !['note', 'recentSnippets', 'hits', 'artifacts', 'reasons'].includes(key))
      .slice(0, 6)
      .map(([key, value]) => fact('spark', humanizeToolName(key), friendlyValue(value))),
  ])
  return {
    facts,
    note: stringField(output, 'note') || (phase === 'running' ? 'Still working…' : undefined),
    sections: [],
  }
}

function fact(icon: DeedFactIcon, label: string, value: string | number | undefined | null): DeedFact | null {
  if (value === undefined || value === null || value === '') return null
  return { icon, label, value: String(value) }
}

function compactFacts(rows: Array<DeedFact | null>): DeedFact[] {
  return rows.filter((row): row is DeedFact => Boolean(row))
}

function asRecord(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {}
  return value as Record<string, unknown>
}

function arrayField(source: Record<string, unknown>, key: string): unknown[] {
  const value = source[key]
  return Array.isArray(value) ? value : []
}

function stringField(source: Record<string, unknown>, key: string): string | undefined {
  const value = source[key]
  return typeof value === 'string' && value.trim() ? value.trim() : undefined
}

function numberField(source: Record<string, unknown>, key: string): number | undefined {
  const value = source[key]
  return typeof value === 'number' && Number.isFinite(value) ? value : undefined
}

function humanizeToolName(value: string): string {
  return value
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .replace(/[_-]+/g, ' ')
    .replace(/\b\w/g, (char) => char.toUpperCase())
    .trim()
}

function friendlyHandle(value: string | undefined): string | undefined {
  if (!value) return undefined
  if (value.includes('@lid')) return 'Channel owner id'
  if (value.includes('@')) return value.split('@')[0] || value
  return value
}

function formatDate(value: string | undefined): string | undefined {
  if (!value) return undefined
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value
  return date.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' })
}

function friendlyValue(value: unknown): string | undefined {
  if (value === null || value === undefined) return undefined
  if (typeof value === 'string') return value.trim() || undefined
  if (typeof value === 'number' || typeof value === 'boolean') return String(value)
  if (Array.isArray(value)) return `${value.length} items`
  return undefined
}

export type DeedPhase = 'running' | 'done' | 'error'

export type ToolDeed = {
  label: string
  hint: string
  phase: DeedPhase
}

const DEED_COPY: Record<string, { running: string; done: string; error: string }> = {
  listListenerPulse: {
    running: 'Checking roster & messages…',
    done: 'Checked roster pulse',
    error: 'Pulse check failed',
  },
  searchProjectDocs: {
    running: 'Checking project docs…',
    done: 'Checked project docs',
    error: 'Docs lookup failed',
  },
  getGroupInfo: {
    running: 'Reading group info…',
    done: 'Loaded group info',
    error: 'Group info unavailable',
  },
  searchGroupMessages: {
    running: 'Searching group messages…',
    done: 'Searched group messages',
    error: 'Message search failed',
  },
  syncListenerArchive: {
    running: 'Syncing message archive…',
    done: 'Archive sync pass done',
    error: 'Archive sync failed',
  },
  ensureArchiveMember: {
    running: 'Loading speaker from archive…',
    done: 'Speaker loaded onto roster',
    error: 'Could not load speaker',
  },
  getMemberProfile: {
    running: 'Loading member profile…',
    done: 'Loaded member profile',
    error: 'Profile unavailable',
  },
  draftOutreach: {
    running: 'Drafting 1:1 outreach…',
    done: 'Outreach draft ready',
    error: 'Draft blocked',
  },
  readArtifact: {
    running: 'Reading attached file…',
    done: 'Read attachment',
    error: 'Could not read attachment',
  },
  listArtifacts: {
    running: 'Listing attachments…',
    done: 'Listed attachments',
    error: 'Could not list attachments',
  },
  searchMembers: {
    running: 'Searching roster…',
    done: 'Roster search done',
    error: 'Roster search failed',
  },
  getMemberHistory: {
    running: 'Loading member history…',
    done: 'Loaded member history',
    error: 'History unavailable',
  },
  evaluateMember: {
    running: 'Evaluating member…',
    done: 'Member evaluated',
    error: 'Evaluation failed',
  },
  evaluateMembers: {
    running: 'Evaluating several members…',
    done: 'Bulk evaluate done',
    error: 'Bulk evaluate failed',
  },
  addToMind: {
    running: 'Adding to Mind…',
    done: 'Added to Mind',
    error: 'Could not add to Mind',
  },
  removeFromMind: {
    running: 'Removing from Mind…',
    done: 'Removed from Mind',
    error: 'Could not remove from Mind',
  },
  updateMemberMind: {
    running: 'Updating mind note…',
    done: 'Mind note updated',
    error: 'Mind update failed',
  },
  proposeLead: {
    running: 'Proposing lead…',
    done: 'Lead proposed',
    error: 'Propose lead failed',
  },
  resolveContact: {
    running: 'Checking contact…',
    done: 'Contact checked',
    error: 'Contact lookup failed',
  },
  openReferralLead: {
    running: 'Opening referral thread…',
    done: 'Referral thread ready',
    error: 'Referral open failed',
  },
  ingestChatExport: {
    running: 'Ingesting chat export…',
    done: 'Chat export ingested',
    error: 'Export ingest failed',
  },
  runInRoomSearchWave: {
    running: 'Running in-room search wave…',
    done: 'In-room search wave ready',
    error: 'Search wave failed',
  },
  startBackgroundHunt: {
    running: 'Queuing background hunt…',
    done: 'Background hunt queued',
    error: 'Could not start hunt',
  },
  getHuntStatus: {
    running: 'Checking hunt…',
    done: 'Hunt status checked',
    error: 'Hunt status failed',
  },
  cancelHunt: {
    running: 'Cancelling hunt…',
    done: 'Hunt cancelled',
    error: 'Could not cancel hunt',
  },
  listScheduledSends: {
    running: 'Checking outbound schedule…',
    done: 'Outbound schedule checked',
    error: 'Schedule lookup failed',
  },
  editScheduledSend: {
    running: 'Updating scheduled send…',
    done: 'Scheduled send updated',
    error: 'Could not update scheduled send',
  },
  cancelScheduledSend: {
    running: 'Cancelling scheduled send…',
    done: 'Scheduled send cancelled',
    error: 'Could not cancel scheduled send',
  },
  storeLearning: {
    running: 'Saving learning…',
    done: 'Learning saved',
    error: 'Could not save learning',
  },
  listLearnings: {
    running: 'Checking learnings…',
    done: 'Learnings checked',
    error: 'Learnings lookup failed',
  },
  recallLearnings: {
    running: 'Recalling memory…',
    done: 'Memory recalled',
    error: 'Memory recall failed',
  },
  updateLearning: {
    running: 'Updating learning…',
    done: 'Learning updated',
    error: 'Could not update learning',
  },
  archiveLearning: {
    running: 'Archiving learning…',
    done: 'Learning archived',
    error: 'Could not archive learning',
  },
  listListenerInbox: {
    running: 'Checking listener inbox…',
    done: 'Listener inbox checked',
    error: 'Inbox lookup failed',
  },
  getInboxThread: {
    running: 'Loading inbox thread…',
    done: 'Inbox thread loaded',
    error: 'Thread unavailable',
  },
  setThreadStrategy: {
    running: 'Saving thread strategy…',
    done: 'Thread strategy saved',
    error: 'Strategy save failed',
  },
}

export function phaseFromState(state: string): DeedPhase {
  const s = state.toLowerCase()
  if (s.includes('error') || s.includes('fail')) return 'error'
  if (s.includes('result') || s.includes('complete') || s.includes('output') || s === 'done') {
    return 'done'
  }
  return 'running'
}

export function toolDeedFor(params: {
  toolName: string
  state: string
  input?: unknown
  output?: unknown
}): ToolDeed {
  let phase = phaseFromState(params.state)
  if (phase === 'done' && outputLooksFailed(params.output)) phase = 'error'
  const copy = DEED_COPY[params.toolName] ?? {
    running: 'Working…',
    done: 'Done',
    error: 'Something failed',
  }
  const subject = pickSubject(params.input, params.output)
  const base = phase === 'running' ? copy.running : phase === 'done' ? copy.done : copy.error
  return {
    label: subject ? `${base.replace(/…$/, '')} · ${subject}` : base,
    hint: subject
      ? `${base.replace(/…$/, '')} · ${subject}. Open for a plain-English summary.`
      : `${base} Open for a plain-English summary.`,
    phase,
  }
}

function outputLooksFailed(output: unknown): boolean {
  if (!output || typeof output !== 'object') return false
  const row = output as Record<string, unknown>
  if (row.blocked === true) return true
  if (row.found === false) return true
  if (row.ok === false) return true
  return false
}

function pickSubject(input: unknown, output: unknown): string {
  for (const source of [input, output]) {
    if (!source || typeof source !== 'object') continue
    const row = source as Record<string, unknown>
    for (const key of ['query', 'reason', 'memberName', 'name', 'filename']) {
      const value = row[key]
      if (typeof value === 'string' && value.trim()) {
        return value.trim().length > 42 ? `${value.trim().slice(0, 42)}…` : value.trim()
      }
    }
  }
  return ''
}

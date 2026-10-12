export type QueuedArtifact = {
  id: string
  name: string
}

export type QueuedUserTurn = {
  text: string
  artifacts: QueuedArtifact[]
}

/** Machine marker kept in message text so the agent (and UI) can resolve blob artifacts. */
export const ARTIFACT_MARKER_RE =
  /<<<artifact\s+id="([^"]+)"\s+name="([^"]*)">>>/g

/**
 * While the agent is mid-tool / streaming, park the user's interrupt.
 * After the in-flight turn settles, flush the oldest queued turn.
 */
export function enqueueInterrupt(
  queue: QueuedUserTurn[],
  turn: QueuedUserTurn,
): QueuedUserTurn[] {
  const text = turn.text.trim()
  if (!text && turn.artifacts.length === 0) return queue
  return [...queue, { text, artifacts: turn.artifacts.map((row) => ({ ...row })) }]
}

export function takeNextInterrupt(queue: QueuedUserTurn[]): {
  next: QueuedUserTurn | null
  rest: QueuedUserTurn[]
} {
  if (queue.length === 0) return { next: null, rest: [] }
  const [next, ...rest] = queue
  return { next: next ?? null, rest }
}

export function formatQueuedUserText(turn: QueuedUserTurn): string {
  const parts: string[] = []
  if (turn.text.trim()) parts.push(turn.text.trim())
  for (const artifact of turn.artifacts) {
    const safeName = artifact.name.replace(/"/g, '')
    parts.push(`<<<artifact id="${artifact.id}" name="${safeName}">>>`)
  }
  return parts.join('\n\n')
}

export function splitUserMessageContent(text: string): {
  body: string
  artifacts: QueuedArtifact[]
} {
  const artifacts: QueuedArtifact[] = []
  const body = text
    .replace(ARTIFACT_MARKER_RE, (_full, id: string, name: string) => {
      artifacts.push({ id, name: name || id })
      return ''
    })
    // legacy raw line from older sends
    .replace(
      /\[Attached artifacts?: ([^\]]+)\]/g,
      (_full, ids: string) => {
        for (const id of ids.split(',').map((part) => part.trim()).filter(Boolean)) {
          artifacts.push({ id, name: id })
        }
        return ''
      },
    )
    .replace(/\n{3,}/g, '\n\n')
    .trim()
  return { body, artifacts }
}

export const MIND_MUTATING_TOOLS = new Set([
  'addToMind',
  'removeFromMind',
  'updateMemberMind',
  'evaluateMember',
  'evaluateMembers',
  'startBackgroundHunt',
  'proposeLead',
  'openReferralLead',
  'ingestChatExport',
])

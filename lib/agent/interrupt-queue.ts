export type QueuedUserTurn = {
  text: string
  artifactIds: string[]
}

/**
 * While the agent is mid-tool / streaming, park the user's interrupt.
 * After the in-flight turn settles, flush the oldest queued turn.
 */
export function enqueueInterrupt(
  queue: QueuedUserTurn[],
  turn: QueuedUserTurn,
): QueuedUserTurn[] {
  const text = turn.text.trim()
  if (!text && turn.artifactIds.length === 0) return queue
  return [...queue, { text, artifactIds: [...turn.artifactIds] }]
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
  if (turn.artifactIds.length > 0) {
    parts.push(
      `[Attached artifact${turn.artifactIds.length === 1 ? '' : 's'}: ${turn.artifactIds.join(', ')}]`,
    )
  }
  return parts.join('\n\n')
}

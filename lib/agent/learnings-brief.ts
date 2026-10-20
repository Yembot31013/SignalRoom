import {
  listActiveLearningsForPrompt,
} from '@/lib/repos/learnings-repo'
import type { Learning } from '@/lib/schemas'

const MAX_LINES = 12

/**
 * Compact always-on brain for prompts / evaluate / inbox.
 * Listener overlays are already first in listActiveLearningsForPrompt.
 */
export function formatLearningsBlock(learnings: Learning[], limit = MAX_LINES): string {
  const active = learnings.filter((row) => row.status === 'active').slice(0, limit)
  if (active.length === 0) return ''
  const lines = active.map((row) => {
    const instead = row.doInstead ? ` → ${row.doInstead}` : ''
    const when = row.when ? ` When: ${row.when}.` : ''
    const title = row.title.trim() ? `${row.title} — ` : ''
    return `- [${row.kind}] ${title}${row.rule}${when}${instead}`
  })
  return [
    'Operator learnings (follow these over generic brief when they conflict):',
    ...lines,
  ].join('\n')
}

export async function compactLearningsBlock(input: {
  workspaceId: string
  listenerId?: string
  limit?: number
}): Promise<string> {
  const learnings = await listActiveLearningsForPrompt({
    workspaceId: input.workspaceId,
    listenerId: input.listenerId,
  })
  return formatLearningsBlock(learnings, input.limit ?? MAX_LINES)
}

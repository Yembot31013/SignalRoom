import { z } from 'zod'
import { lintOutreachDraft } from '@/lib/agent/safety-lint'
import { defineTool } from './types'

const inputSchema = z.object({
  memberName: z.string().min(1),
  pain: z.string().min(1),
})

const outputSchema = z.object({
  draft: z.string(),
  blocked: z.boolean(),
  reasons: z.array(z.string()),
})

export function createDraftOutreachTool() {
  return defineTool({
    name: 'draftOutreach',
    label: 'Draft outreach',
    description:
      'Draft a careful 1:1 DM after a real pain signal. Never drafts group posts — SignalRoom does not message the group.',
    inputSchema,
    outputSchema,
    ui: {
      label: 'Drafting a message',
      summary: (input) => {
        const parsed = inputSchema.safeParse(input)
        return parsed.success ? `Draft for ${parsed.data.memberName}` : 'Drafting outreach'
      },
    },
    execute: async ({ memberName, pain }) => {
      const draft = `Hi ${memberName} — saw your note about ${pain}. If useful I can show how we keep assignment and rider proof in one place, no group spam.`
      const lint = lintOutreachDraft(draft, 'direct')
      return {
        draft: lint.ok ? draft : '',
        blocked: !lint.ok,
        reasons: lint.ok ? [] : lint.flags.map((flag) => flag.reason),
      }
    },
  })
}

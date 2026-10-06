import { z } from 'zod'
import { lintOutreachDraft } from '@/lib/agent/safety-lint'
import { defineTool } from './types'

const inputSchema = z.object({
  memberName: z.string().min(1),
  pain: z.string().min(1),
  channel: z.enum(['group', 'direct']),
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
      'Draft a careful message. Use channel=group only for a helpful intro, never a pitch. Direct is 1:1 after a real pain signal.',
    inputSchema,
    outputSchema,
    ui: {
      label: 'Drafting a message',
      summary: (input) => {
        const parsed = inputSchema.safeParse(input)
        return parsed.success ? `Draft for ${parsed.data.memberName}` : 'Drafting outreach'
      },
    },
    execute: async ({ memberName, pain, channel }) => {
      const draft =
        channel === 'group'
          ? `Hey everyone — I’m here mostly to listen. If fleet / dispatch chaos comes up, happy to share what’s worked for us. No pitch.`
          : `Hi ${memberName} — saw your note about ${pain}. If useful I can show how we keep assignment and rider proof in one place, no group spam.`
      const lint = lintOutreachDraft(draft, channel)
      return {
        draft: lint.ok ? draft : '',
        blocked: !lint.ok,
        reasons: lint.ok ? [] : lint.flags.map((flag) => flag.reason),
      }
    },
  })
}

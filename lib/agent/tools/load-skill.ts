import { z } from 'zod'
import { listSkillMetadata } from '@/lib/agent/skills/catalog'
import { loadSkill } from '@/lib/agent/skills/load'
import { defineTool } from './types'
import type { AgentToolContext } from './context'

const inputSchema = z.object({
  name: z.string().min(1).describe('Skill name from the available skills index'),
})

const outputSchema = z.object({
  ok: z.boolean(),
  name: z.string().optional(),
  content: z.string().optional(),
  truncated: z.boolean().optional(),
  error: z.string().optional(),
  available: z.array(z.string()).optional(),
})

export function createLoadSkillTool(_ctx: AgentToolContext) {
  return defineTool({
    name: 'loadSkill',
    label: 'Load skill',
    description:
      'Load specialized instructions for this turn (personality, intent routing, drafting, booking, loops, referrals). Use when the skill index matches the task. Load only what you need.',
    inputSchema,
    outputSchema,
    ui: {
      label: 'Loading skill',
      summary: (input) => {
        const parsed = inputSchema.safeParse(input)
        return parsed.success ? `Loaded skill “${parsed.data.name}”` : 'Loaded a skill'
      },
    },
    execute: async ({ name }) => {
      const result = loadSkill(name)
      if (!result.ok) {
        return {
          ok: false,
          error: result.error,
          available: listSkillMetadata().map((row) => row.name),
        }
      }
      return {
        ok: true,
        name: result.name,
        content: result.content,
        truncated: result.truncated,
      }
    },
  })
}

import { z } from 'zod'
import { ensureChannelAdapters, getChannelAdapter } from '@/lib/channels'
import { getListener } from '@/lib/repos'
import { defineTool } from './types'
import type { AgentToolContext } from './context'

const inputSchema = z.object({
  reason: z
    .string()
    .min(1)
    .describe('Why you need group metadata — e.g. user said “this group used to…”'),
})

const outputSchema = z.object({
  found: z.boolean(),
  name: z.string(),
  description: z.string(),
  owner: z.string().optional(),
  memberCount: z.number().optional(),
  createdAt: z.string().optional(),
  note: z.string(),
})

export function createGetGroupInfoTool(ctx: AgentToolContext) {
  return defineTool({
    name: 'getGroupInfo',
    label: 'Get group info',
    description:
      'Fetch the attached WhatsApp/Telegram group subject, description, and basic metadata. Call when purpose or conversation refers to what the group is for, used to be, or who it serves. Read-only — never posts.',
    inputSchema,
    outputSchema,
    ui: {
      label: 'Checking group info',
      summary: (input) => {
        const parsed = inputSchema.safeParse(input)
        return parsed.success ? `Group context: ${parsed.data.reason}` : 'Checking group info'
      },
    },
    execute: async ({ reason }) => {
      const listener = await getListener(ctx.listenerId)
      if (!listener?.groupId) {
        return {
          found: false,
          name: '',
          description: '',
          note: 'No group is attached to this listener.',
        }
      }
      ensureChannelAdapters()
      try {
        const info = await getChannelAdapter(listener.channel).getGroupInfo(
          ctx.workspaceId,
          listener.groupId,
        )
        const hasDesc = info.description.trim().length > 0
        return {
          found: true,
          name: info.name,
          description: info.description,
          ...(info.owner ? { owner: info.owner } : {}),
          ...(info.memberCount !== undefined ? { memberCount: info.memberCount } : {}),
          ...(info.createdAt ? { createdAt: info.createdAt } : {}),
          note: hasDesc
            ? `Loaded for: ${reason}. Use as extra context only — do not contradict the workspace brief.`
            : `Loaded for: ${reason}. Group has no description; rely on name + live messages.`,
        }
      } catch {
        return {
          found: false,
          name: listener.groupName ?? '',
          description: '',
          note: `Could not load group metadata (${reason}). Use the group name and recent messages instead.`,
        }
      }
    },
  })
}

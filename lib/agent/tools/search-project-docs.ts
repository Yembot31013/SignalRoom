import { z } from 'zod'
import { docsSearchIndex } from '@/lib/docs/brief'
import { getWorkspace } from '@/lib/repos'
import { defineTool } from './types'
import type { AgentToolContext } from './context'

const inputSchema = z.object({
  query: z.string().min(1),
})

const outputSchema = z.object({
  hits: z.array(
    z.object({
      title: z.string(),
      excerpt: z.string(),
    }),
  ),
})

export function createSearchProjectDocsTool(ctx: AgentToolContext) {
  return defineTool({
    name: 'searchProjectDocs',
    label: 'Search project docs',
    description: 'Search the workspace product docs for pricing, proof, and positioning.',
    inputSchema,
    outputSchema,
    ui: {
      label: 'Searching product docs',
      summary: (input) => {
        const parsed = inputSchema.safeParse(input)
        return parsed.success ? `Looked up “${parsed.data.query}”` : 'Looked up product docs'
      },
    },
    execute: async ({ query }) => {
      const workspace = await getWorkspace(ctx.workspaceId)
      if (!workspace) {
        return { hits: [{ title: 'No workspace', excerpt: 'Generate a workspace first.' }] }
      }
      const haystacks = docsSearchIndex(workspace.docs)
      const needle = query.toLowerCase()
      const hits = haystacks.filter(
        (item) =>
          item.title.toLowerCase().includes(needle) || item.excerpt.toLowerCase().includes(needle),
      )
      return {
        hits:
          hits.length > 0
            ? hits.slice(0, 6)
            : [{ title: 'No match', excerpt: `Nothing in docs mentioned “${query}”.` }],
      }
    },
  })
}

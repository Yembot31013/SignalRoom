import { tool } from 'ai'
import type { AgentToolContext } from './tools'
import { createDraftOutreachTool } from './tools/draft-outreach'
import { createSearchProjectDocsTool } from './tools/search-project-docs'

export function createSdkTools(ctx: AgentToolContext) {
  const search = createSearchProjectDocsTool(ctx)
  const draft = createDraftOutreachTool()
  return {
    searchProjectDocs: tool({
      description: search.description,
      inputSchema: search.inputSchema,
      execute: search.execute,
    }),
    draftOutreach: tool({
      description: draft.description,
      inputSchema: draft.inputSchema,
      execute: draft.execute,
    }),
  }
}

import { tool } from 'ai'
import type { AgentToolContext } from './tools'
import { createDraftOutreachTool } from './tools/draft-outreach'
import { createGetGroupInfoTool } from './tools/get-group-info'
import { createSearchProjectDocsTool } from './tools/search-project-docs'

export function createSdkTools(ctx: AgentToolContext) {
  const search = createSearchProjectDocsTool(ctx)
  const groupInfo = createGetGroupInfoTool(ctx)
  const draft = createDraftOutreachTool()
  return {
    searchProjectDocs: tool({
      description: search.description,
      inputSchema: search.inputSchema,
      execute: search.execute,
    }),
    getGroupInfo: tool({
      description: groupInfo.description,
      inputSchema: groupInfo.inputSchema,
      execute: groupInfo.execute,
    }),
    draftOutreach: tool({
      description: draft.description,
      inputSchema: draft.inputSchema,
      execute: draft.execute,
    }),
  }
}

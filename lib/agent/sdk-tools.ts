import { tool } from 'ai'
import type { AgentToolContext } from './tools'
import { createDraftOutreachTool } from './tools/draft-outreach'
import { createGetGroupInfoTool } from './tools/get-group-info'
import { createGetMemberProfileTool } from './tools/get-member-profile'
import { createListListenerPulseTool } from './tools/list-listener-pulse'
import { createListArtifactsTool, createReadArtifactTool } from './tools/read-artifact'
import { createSearchProjectDocsTool } from './tools/search-project-docs'

export function createSdkTools(ctx: AgentToolContext) {
  const pulse = createListListenerPulseTool(ctx)
  const search = createSearchProjectDocsTool(ctx)
  const groupInfo = createGetGroupInfoTool(ctx)
  const memberProfile = createGetMemberProfileTool(ctx)
  const listArtifacts = createListArtifactsTool(ctx)
  const readArtifact = createReadArtifactTool(ctx)
  const draft = createDraftOutreachTool()
  return {
    listListenerPulse: tool({
      description: pulse.description,
      inputSchema: pulse.inputSchema,
      execute: pulse.execute,
    }),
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
    getMemberProfile: tool({
      description: memberProfile.description,
      inputSchema: memberProfile.inputSchema,
      execute: memberProfile.execute,
    }),
    listArtifacts: tool({
      description: listArtifacts.description,
      inputSchema: listArtifacts.inputSchema,
      execute: listArtifacts.execute,
    }),
    readArtifact: tool({
      description: readArtifact.description,
      inputSchema: readArtifact.inputSchema,
      execute: readArtifact.execute,
    }),
    draftOutreach: tool({
      description: draft.description,
      inputSchema: draft.inputSchema,
      execute: draft.execute,
    }),
  }
}

import { createDraftOutreachTool } from './draft-outreach'
import { createGetGroupInfoTool } from './get-group-info'
import { createGetMemberProfileTool } from './get-member-profile'
import { createListListenerPulseTool } from './list-listener-pulse'
import { createListArtifactsTool, createReadArtifactTool } from './read-artifact'
import { createSearchProjectDocsTool } from './search-project-docs'
import type { AgentToolContext } from './context'

export function createAgentToolset(ctx: AgentToolContext) {
  return [
    createListListenerPulseTool(ctx),
    createSearchProjectDocsTool(ctx),
    createGetGroupInfoTool(ctx),
    createGetMemberProfileTool(ctx),
    createListArtifactsTool(ctx),
    createReadArtifactTool(ctx),
    createDraftOutreachTool(),
  ] as const
}

export function getAgentTool(name: string, ctx: AgentToolContext) {
  return createAgentToolset(ctx).find((tool) => tool.name === name) ?? null
}

export { defineTool } from './types'
export type { AgentToolDefinition, ToolUiCopy } from './types'
export type { AgentToolContext } from './context'

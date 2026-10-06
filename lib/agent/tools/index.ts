import { createDraftOutreachTool } from './draft-outreach'
import { createGetGroupInfoTool } from './get-group-info'
import { createListArtifactsTool, createReadArtifactTool } from './read-artifact'
import { createSearchProjectDocsTool } from './search-project-docs'
import type { AgentToolContext } from './context'

export function createAgentToolset(ctx: AgentToolContext) {
  return [
    createSearchProjectDocsTool(ctx),
    createGetGroupInfoTool(ctx),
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

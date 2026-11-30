import { createDraftOutreachTool } from './draft-outreach'
import { createGetGroupInfoTool } from './get-group-info'
import { createGetMemberHistoryTool } from './get-member-history'
import { createGetMemberProfileTool } from './get-member-profile'
import {
  createGetInboxThreadTool,
  createListListenerInboxTool,
  createSetThreadStrategyTool,
} from './inbox-bridge'
import { createIngestChatExportTool } from './ingest-chat-export'
import { createLoadSkillTool } from './load-skill'
import { createListListenerPulseTool } from './list-listener-pulse'
import { createSetThreadOutreachTool } from './set-thread-outreach'
import { createCancelScheduledSendTool } from './cancel-scheduled-send'
import { createEditScheduledSendTool } from './edit-scheduled-send'
import {
  createArchiveLearningTool,
  createListLearningsTool,
  createRecallLearningsTool,
  createStoreLearningTool,
  createUpdateLearningTool,
} from './learnings'
import { createListScheduledSendsTool } from './list-scheduled-sends'
import {
  createAddToMindTool,
  createEvaluateMemberTool,
  createEvaluateMembersTool,
  createRemoveFromMindTool,
  createUpdateMemberMindTool,
} from './mind-tools'
import { createProposeLeadTool } from './propose-lead'
import { createOpenReferralLeadTool } from './open-referral-lead'
import { createResolveContactTool } from './resolve-contact'
import { createListArtifactsTool, createReadArtifactTool } from './read-artifact'
import { createSearchGroupMessagesTool } from './search-group-messages'
import { createRunInRoomSearchWaveTool } from './run-in-room-search-wave'
import { createSearchMembersTool } from './search-members'
import { createSearchProjectDocsTool } from './search-project-docs'
import { createEnsureArchiveMemberTool } from './ensure-archive-member'
import { createSyncListenerArchiveTool } from './sync-listener-archive'
import {
  createCancelHuntTool,
  createGetHuntStatusTool,
  createStartBackgroundHuntTool,
} from './background-hunt'
import type { AgentToolContext } from './context'

export function createAgentToolset(ctx: AgentToolContext) {
  return [
    createLoadSkillTool(ctx),
    createSetThreadOutreachTool(ctx),
    createListListenerPulseTool(ctx),
    createSyncListenerArchiveTool(ctx),
    createSearchProjectDocsTool(ctx),
    createGetGroupInfoTool(ctx),
    createGetMemberProfileTool(ctx),
    createListArtifactsTool(ctx),
    createReadArtifactTool(ctx),
    createDraftOutreachTool(ctx),
    createSearchMembersTool(ctx),
    createSearchGroupMessagesTool(ctx),
    createRunInRoomSearchWaveTool(ctx),
    createEnsureArchiveMemberTool(ctx),
    createGetMemberHistoryTool(ctx),
    createEvaluateMemberTool(ctx),
    createEvaluateMembersTool(ctx),
    createStartBackgroundHuntTool(ctx),
    createGetHuntStatusTool(ctx),
    createCancelHuntTool(ctx),
    createAddToMindTool(ctx),
    createRemoveFromMindTool(ctx),
    createUpdateMemberMindTool(ctx),
    createProposeLeadTool(ctx),
    createResolveContactTool(ctx),
    createOpenReferralLeadTool(ctx),
    createIngestChatExportTool(ctx),
    createListListenerInboxTool(ctx),
    createGetInboxThreadTool(ctx),
    createSetThreadStrategyTool(ctx),
    createListScheduledSendsTool(ctx),
    createEditScheduledSendTool(ctx),
    createCancelScheduledSendTool(ctx),
    createStoreLearningTool(ctx),
    createListLearningsTool(ctx),
    createRecallLearningsTool(ctx),
    createUpdateLearningTool(ctx),
    createArchiveLearningTool(ctx),
  ] as const
}

export function getAgentTool(name: string, ctx: AgentToolContext) {
  return createAgentToolset(ctx).find((tool) => tool.name === name) ?? null
}

export { defineTool } from './types'
export type { AgentToolDefinition, ToolUiCopy } from './types'
export type { AgentToolContext } from './context'

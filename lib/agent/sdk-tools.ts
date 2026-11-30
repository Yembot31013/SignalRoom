import { tool } from 'ai'
import type { AgentToolContext } from './tools'
import { createDraftOutreachTool } from './tools/draft-outreach'
import { createGetGroupInfoTool } from './tools/get-group-info'
import { createGetMemberHistoryTool } from './tools/get-member-history'
import { createGetMemberProfileTool } from './tools/get-member-profile'
import {
  createGetInboxThreadTool,
  createListListenerInboxTool,
  createSetThreadStrategyTool,
} from './tools/inbox-bridge'
import { createIngestChatExportTool } from './tools/ingest-chat-export'
import { createLoadSkillTool } from './tools/load-skill'
import { createListListenerPulseTool } from './tools/list-listener-pulse'
import { createSetThreadOutreachTool } from './tools/set-thread-outreach'
import { createCancelScheduledSendTool } from './tools/cancel-scheduled-send'
import { createEditScheduledSendTool } from './tools/edit-scheduled-send'
import {
  createArchiveLearningTool,
  createListLearningsTool,
  createRecallLearningsTool,
  createStoreLearningTool,
  createUpdateLearningTool,
} from './tools/learnings'
import { createListScheduledSendsTool } from './tools/list-scheduled-sends'
import {
  createAddToMindTool,
  createEvaluateMemberTool,
  createEvaluateMembersTool,
  createRemoveFromMindTool,
  createUpdateMemberMindTool,
} from './tools/mind-tools'
import { createProposeLeadTool } from './tools/propose-lead'
import { createOpenReferralLeadTool } from './tools/open-referral-lead'
import { createResolveContactTool } from './tools/resolve-contact'
import { createListArtifactsTool, createReadArtifactTool } from './tools/read-artifact'
import { createSearchGroupMessagesTool } from './tools/search-group-messages'
import { createRunInRoomSearchWaveTool } from './tools/run-in-room-search-wave'
import { createSearchMembersTool } from './tools/search-members'
import { createSearchProjectDocsTool } from './tools/search-project-docs'
import { createEnsureArchiveMemberTool } from './tools/ensure-archive-member'
import { createSyncListenerArchiveTool } from './tools/sync-listener-archive'
import {
  createCancelHuntTool,
  createGetHuntStatusTool,
  createStartBackgroundHuntTool,
} from './tools/background-hunt'

export function createSdkTools(ctx: AgentToolContext) {
  const loadSkillTool = createLoadSkillTool(ctx)
  const setThreadOutreach = createSetThreadOutreachTool(ctx)
  const pulse = createListListenerPulseTool(ctx)
  const syncArchive = createSyncListenerArchiveTool(ctx)
  const searchDocs = createSearchProjectDocsTool(ctx)
  const groupInfo = createGetGroupInfoTool(ctx)
  const memberProfile = createGetMemberProfileTool(ctx)
  const listArtifacts = createListArtifactsTool(ctx)
  const readArtifact = createReadArtifactTool(ctx)
  const draft = createDraftOutreachTool(ctx)
  const searchMembers = createSearchMembersTool(ctx)
  const searchGroupMessages = createSearchGroupMessagesTool(ctx)
  const runInRoomSearchWave = createRunInRoomSearchWaveTool(ctx)
  const ensureArchiveMember = createEnsureArchiveMemberTool(ctx)
  const memberHistory = createGetMemberHistoryTool(ctx)
  const evaluateMember = createEvaluateMemberTool(ctx)
  const evaluateMembers = createEvaluateMembersTool(ctx)
  const startBackgroundHunt = createStartBackgroundHuntTool(ctx)
  const getHuntStatus = createGetHuntStatusTool(ctx)
  const cancelHunt = createCancelHuntTool(ctx)
  const addToMind = createAddToMindTool(ctx)
  const removeFromMind = createRemoveFromMindTool(ctx)
  const updateMemberMind = createUpdateMemberMindTool(ctx)
  const proposeLead = createProposeLeadTool(ctx)
  const resolveContact = createResolveContactTool(ctx)
  const openReferralLead = createOpenReferralLeadTool(ctx)
  const ingestChatExport = createIngestChatExportTool(ctx)
  const listListenerInbox = createListListenerInboxTool(ctx)
  const getInboxThread = createGetInboxThreadTool(ctx)
  const setThreadStrategy = createSetThreadStrategyTool(ctx)
  const listScheduledSends = createListScheduledSendsTool(ctx)
  const editScheduledSend = createEditScheduledSendTool(ctx)
  const cancelScheduledSend = createCancelScheduledSendTool(ctx)
  const storeLearning = createStoreLearningTool(ctx)
  const listLearnings = createListLearningsTool(ctx)
  const recallLearnings = createRecallLearningsTool(ctx)
  const updateLearning = createUpdateLearningTool(ctx)
  const archiveLearning = createArchiveLearningTool(ctx)

  return {
    loadSkill: tool({
      description: loadSkillTool.description,
      inputSchema: loadSkillTool.inputSchema,
      execute: loadSkillTool.execute,
    }),
    setThreadOutreach: tool({
      description: setThreadOutreach.description,
      inputSchema: setThreadOutreach.inputSchema,
      execute: setThreadOutreach.execute,
    }),
    listListenerPulse: tool({
      description: pulse.description,
      inputSchema: pulse.inputSchema,
      execute: pulse.execute,
    }),
    syncListenerArchive: tool({
      description: syncArchive.description,
      inputSchema: syncArchive.inputSchema,
      execute: syncArchive.execute,
    }),
    searchProjectDocs: tool({
      description: searchDocs.description,
      inputSchema: searchDocs.inputSchema,
      execute: searchDocs.execute,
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
    searchMembers: tool({
      description: searchMembers.description,
      inputSchema: searchMembers.inputSchema,
      execute: searchMembers.execute,
    }),
    searchGroupMessages: tool({
      description: searchGroupMessages.description,
      inputSchema: searchGroupMessages.inputSchema,
      execute: searchGroupMessages.execute,
    }),
    runInRoomSearchWave: tool({
      description: runInRoomSearchWave.description,
      inputSchema: runInRoomSearchWave.inputSchema,
      execute: runInRoomSearchWave.execute,
    }),
    ensureArchiveMember: tool({
      description: ensureArchiveMember.description,
      inputSchema: ensureArchiveMember.inputSchema,
      execute: ensureArchiveMember.execute,
    }),
    getMemberHistory: tool({
      description: memberHistory.description,
      inputSchema: memberHistory.inputSchema,
      execute: memberHistory.execute,
    }),
    evaluateMember: tool({
      description: evaluateMember.description,
      inputSchema: evaluateMember.inputSchema,
      execute: evaluateMember.execute,
    }),
    evaluateMembers: tool({
      description: evaluateMembers.description,
      inputSchema: evaluateMembers.inputSchema,
      execute: evaluateMembers.execute,
    }),
    startBackgroundHunt: tool({
      description: startBackgroundHunt.description,
      inputSchema: startBackgroundHunt.inputSchema,
      execute: startBackgroundHunt.execute,
    }),
    getHuntStatus: tool({
      description: getHuntStatus.description,
      inputSchema: getHuntStatus.inputSchema,
      execute: getHuntStatus.execute,
    }),
    cancelHunt: tool({
      description: cancelHunt.description,
      inputSchema: cancelHunt.inputSchema,
      execute: cancelHunt.execute,
    }),
    addToMind: tool({
      description: addToMind.description,
      inputSchema: addToMind.inputSchema,
      execute: addToMind.execute,
    }),
    removeFromMind: tool({
      description: removeFromMind.description,
      inputSchema: removeFromMind.inputSchema,
      execute: removeFromMind.execute,
    }),
    updateMemberMind: tool({
      description: updateMemberMind.description,
      inputSchema: updateMemberMind.inputSchema,
      execute: updateMemberMind.execute,
    }),
    proposeLead: tool({
      description: proposeLead.description,
      inputSchema: proposeLead.inputSchema,
      execute: proposeLead.execute,
    }),
    resolveContact: tool({
      description: resolveContact.description,
      inputSchema: resolveContact.inputSchema,
      execute: resolveContact.execute,
    }),
    openReferralLead: tool({
      description: openReferralLead.description,
      inputSchema: openReferralLead.inputSchema,
      execute: openReferralLead.execute,
    }),
    ingestChatExport: tool({
      description: ingestChatExport.description,
      inputSchema: ingestChatExport.inputSchema,
      execute: ingestChatExport.execute,
    }),
    listListenerInbox: tool({
      description: listListenerInbox.description,
      inputSchema: listListenerInbox.inputSchema,
      execute: listListenerInbox.execute,
    }),
    getInboxThread: tool({
      description: getInboxThread.description,
      inputSchema: getInboxThread.inputSchema,
      execute: getInboxThread.execute,
    }),
    setThreadStrategy: tool({
      description: setThreadStrategy.description,
      inputSchema: setThreadStrategy.inputSchema,
      execute: setThreadStrategy.execute,
    }),
    listScheduledSends: tool({
      description: listScheduledSends.description,
      inputSchema: listScheduledSends.inputSchema,
      execute: listScheduledSends.execute,
    }),
    editScheduledSend: tool({
      description: editScheduledSend.description,
      inputSchema: editScheduledSend.inputSchema,
      execute: editScheduledSend.execute,
    }),
    cancelScheduledSend: tool({
      description: cancelScheduledSend.description,
      inputSchema: cancelScheduledSend.inputSchema,
      execute: cancelScheduledSend.execute,
    }),
    storeLearning: tool({
      description: storeLearning.description,
      inputSchema: storeLearning.inputSchema,
      execute: storeLearning.execute,
    }),
    listLearnings: tool({
      description: listLearnings.description,
      inputSchema: listLearnings.inputSchema,
      execute: listLearnings.execute,
    }),
    recallLearnings: tool({
      description: recallLearnings.description,
      inputSchema: recallLearnings.inputSchema,
      execute: recallLearnings.execute,
    }),
    updateLearning: tool({
      description: updateLearning.description,
      inputSchema: updateLearning.inputSchema,
      execute: updateLearning.execute,
    }),
    archiveLearning: tool({
      description: archiveLearning.description,
      inputSchema: archiveLearning.inputSchema,
      execute: archiveLearning.execute,
    }),
  }
}

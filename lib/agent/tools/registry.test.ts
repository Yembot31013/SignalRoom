import { describe, expect, it } from 'vitest'
import { wizardDraftInputSchema } from '@/lib/listeners/wizard'
import { isLikelyJsShell } from '@/lib/crawl/detect'
import { getAgentTool } from '@/lib/agent/tools'
import { ensureChannelAdapters, getChannelAdapter } from '@/lib/channels'

describe('wizard step validation', () => {
  it('requires a channel after the first step', () => {
    const parsed = wizardDraftInputSchema.safeParse({
      step: 'connect',
      inheritProjectTargeting: true,
      purposePrompt: '',
      avoidAdmins: true,
      name: '',
    })
    expect(parsed.success).toBe(false)
  })

  it('requires a group before review', () => {
    const parsed = wizardDraftInputSchema.safeParse({
      step: 'review',
      channel: 'telegram',
      inheritProjectTargeting: true,
      purposePrompt: 'fleet operators',
      avoidAdmins: true,
      name: 'Lagos Founders',
    })
    expect(parsed.success).toBe(false)
  })

  it('accepts a complete review draft without any group message', () => {
    const parsed = wizardDraftInputSchema.safeParse({
      step: 'review',
      channel: 'telegram',
      groupId: 'g1',
      groupName: 'Lagos Founders',
      inheritProjectTargeting: true,
      purposePrompt: 'fleet operators',
      avoidAdmins: true,
      name: 'Fleet listen',
    })
    expect(parsed.success).toBe(true)
  })
})

describe('crawl js-shell detection', () => {
  it('flags empty client-rendered shells', () => {
    expect(isLikelyJsShell('<html><body><div id="root"></div><script src="/app.js"></script></body></html>')).toBe(
      true,
    )
  })

  it('accepts real HTML content', () => {
    expect(
      isLikelyJsShell(
        '<html><body><h1>Kilo Business</h1><p>Fleet software for courier companies across Lagos with live rider tracking and proof of delivery.</p></body></html>',
      ),
    ).toBe(false)
  })
})

describe('registries', () => {
  it('exposes pulse, mind, and inbox bridge tools', () => {
    const ctx = { workspaceId: 'ws_1', listenerId: 'lsn_1' }
    expect(getAgentTool('loadSkill', ctx)?.name).toBe('loadSkill')
    expect(getAgentTool('setThreadOutreach', ctx)?.name).toBe('setThreadOutreach')
    expect(getAgentTool('listListenerPulse', ctx)?.name).toBe('listListenerPulse')
    expect(getAgentTool('searchProjectDocs', ctx)?.name).toBe('searchProjectDocs')
    expect(getAgentTool('getGroupInfo', ctx)?.name).toBe('getGroupInfo')
    expect(getAgentTool('getMemberProfile', ctx)?.name).toBe('getMemberProfile')
    expect(getAgentTool('listArtifacts', ctx)?.name).toBe('listArtifacts')
    expect(getAgentTool('readArtifact', ctx)?.name).toBe('readArtifact')
    expect(getAgentTool('searchMembers', ctx)?.name).toBe('searchMembers')
    expect(getAgentTool('searchGroupMessages', ctx)?.name).toBe('searchGroupMessages')
    expect(getAgentTool('runInRoomSearchWave', ctx)?.name).toBe('runInRoomSearchWave')
    expect(getAgentTool('syncListenerArchive', ctx)?.name).toBe('syncListenerArchive')
    expect(getAgentTool('ensureArchiveMember', ctx)?.name).toBe('ensureArchiveMember')
    expect(getAgentTool('evaluateMembers', ctx)?.name).toBe('evaluateMembers')
    expect(getAgentTool('startBackgroundHunt', ctx)?.name).toBe('startBackgroundHunt')
    expect(getAgentTool('getHuntStatus', ctx)?.name).toBe('getHuntStatus')
    expect(getAgentTool('cancelHunt', ctx)?.name).toBe('cancelHunt')
    expect(getAgentTool('addToMind', ctx)?.name).toBe('addToMind')
    expect(getAgentTool('proposeLead', ctx)?.name).toBe('proposeLead')
    expect(getAgentTool('resolveContact', ctx)?.name).toBe('resolveContact')
    expect(getAgentTool('openReferralLead', ctx)?.name).toBe('openReferralLead')
    expect(getAgentTool('ingestChatExport', ctx)?.name).toBe('ingestChatExport')
    expect(getAgentTool('setThreadStrategy', ctx)?.name).toBe('setThreadStrategy')
    expect(getAgentTool('listScheduledSends', ctx)?.name).toBe('listScheduledSends')
    expect(getAgentTool('editScheduledSend', ctx)?.name).toBe('editScheduledSend')
    expect(getAgentTool('cancelScheduledSend', ctx)?.name).toBe('cancelScheduledSend')
    expect(getAgentTool('storeLearning', ctx)?.name).toBe('storeLearning')
    expect(getAgentTool('listLearnings', ctx)?.name).toBe('listLearnings')
    expect(getAgentTool('recallLearnings', ctx)?.name).toBe('recallLearnings')
    expect(getAgentTool('updateLearning', ctx)?.name).toBe('updateLearning')
    expect(getAgentTool('archiveLearning', ctx)?.name).toBe('archiveLearning')
  })

  it('registers whatsapp and telegram adapters that refuse group send', async () => {
    ensureChannelAdapters()
    expect(getChannelAdapter('whatsapp').channel).toBe('whatsapp')
    expect(getChannelAdapter('telegram').channel).toBe('telegram')
    await expect(
      getChannelAdapter('whatsapp').sendGroupMessage({
        workspaceId: 'ws_1',
        groupId: 'g1',
        text: 'hi',
      }),
    ).rejects.toThrow(/never posts in the group/i)
  })
})

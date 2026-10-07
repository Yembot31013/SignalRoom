import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { createListListenerPulseTool } from '@/lib/agent/tools/list-listener-pulse'
import { resetEnvCache } from '@/lib/env'
import { resetKvForTests } from '@/lib/kv'
import { saveMember } from '@/lib/repos'

describe('listListenerPulse tool', () => {
  beforeEach(() => {
    process.env.APP_MODE = 'demo'
    resetEnvCache()
    resetKvForTests()
  })

  afterEach(() => {
    resetKvForTests()
    resetEnvCache()
  })

  it('reports zero messages so the agent can wait / ask for export', async () => {
    await saveMember({
      id: 'mem_1',
      workspaceId: 'ws_1',
      listenerId: 'lsn_1',
      channelUserId: '234801',
      name: 'Ada',
      company: '',
      messagesCount: 0,
      lastActiveAt: '2026-10-06T10:00:00.000Z',
      status: 'passive',
      aiMindCategory: 'passive',
      aiMindThought: 'Roster sync',
      lastSnippet: '',
      reasoning: '',
      messages: [],
    })
    const tool = createListListenerPulseTool({ workspaceId: 'ws_1', listenerId: 'lsn_1' })
    const result = await tool.execute({ reason: 'kickoff' })
    expect(result.memberCount).toBe(1)
    expect(result.messagesTotal).toBe(0)
    expect(result.note).toMatch(/0 captured group messages/i)
    expect(result.note).toMatch(/export/i)
  })
})

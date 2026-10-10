import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { createListListenerPulseTool } from '@/lib/agent/tools/list-listener-pulse'
import {
  appendArchiveMessages,
  emptyMessageArchive,
} from '@/lib/channels/message-archive'
import { resetEnvCache } from '@/lib/env'
import { resetKvForTests } from '@/lib/kv'
import { saveListener, saveMember } from '@/lib/repos'
import type { Listener } from '@/lib/schemas'

function baseListener(overrides: Partial<Listener> & Pick<Listener, 'id' | 'channel'>): Listener {
  return {
    workspaceId: 'ws_1',
    slug: 'fleet',
    name: 'Fleet listen',
    status: 'active',
    groupName: 'Lagos Ops',
    purposePrompt: 'fleet operators',
    avoidAdmins: true,
    activeStreamId: null,
    createdAt: '2026-10-06T10:00:00.000Z',
    updatedAt: '2026-10-06T10:00:00.000Z',
    ...overrides,
  }
}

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

  it('distinguishes lean roster from empty archive', async () => {
    await saveListener(baseListener({ id: 'lsn_1', channel: 'telegram' }))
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
    expect(result.rosterCount).toBe(1)
    expect(result.archiveMessageCount).toBe(0)
    expect(result.messagesTotal).toBe(0)
    expect(result.note).toMatch(/lean roster/i)
    expect(result.note).not.toMatch(/cron/i)
  })

  it('on WhatsApp with empty archive, steers toward chat export', async () => {
    await saveListener(baseListener({ id: 'lsn_wa', channel: 'whatsapp' }))
    await saveMember({
      id: 'mem_wa',
      workspaceId: 'ws_1',
      listenerId: 'lsn_wa',
      channelUserId: '234801',
      name: 'Ada',
      company: '',
      messagesCount: 0,
      lastActiveAt: '2026-10-06T10:00:00.000Z',
      status: 'passive',
      aiMindCategory: 'passive',
      aiMindThought: '',
      lastSnippet: '',
      reasoning: '',
      messages: [],
    })
    const tool = createListListenerPulseTool({ workspaceId: 'ws_1', listenerId: 'lsn_wa' })
    const result = await tool.execute({ reason: 'kickoff' })
    expect(result.archiveMessageCount).toBe(0)
    expect(result.note).toMatch(/export/i)
    expect(result.note).toMatch(/\.txt|paperclip/i)
    expect(result.note).not.toMatch(/cron/i)
    expect(result.note).not.toMatch(/webhook/i)
  })

  it('reports archive counts so the agent does not claim zero messages', async () => {
    await saveListener(baseListener({ id: 'lsn_1', channel: 'telegram' }))
    await appendArchiveMessages(
      emptyMessageArchive({
        listenerId: 'lsn_1',
        workspaceId: 'ws_1',
        channel: 'telegram',
        groupId: '-1001',
      }),
      [
        {
          id: 'tg_1',
          senderId: '99',
          senderName: 'Fleet Boss',
          text: 'Need riders for my dispatch company',
          sentAt: '2026-10-07T10:00:00.000Z',
        },
      ],
    )
    const tool = createListListenerPulseTool({ workspaceId: 'ws_1', listenerId: 'lsn_1' })
    const result = await tool.execute({ reason: 'kickoff' })
    expect(result.archiveMessageCount).toBe(1)
    expect(result.messagesTotal).toBe(1)
    expect(result.messagesToday).toBeGreaterThanOrEqual(0)
    expect(result.messagesThisWeek).toBeGreaterThanOrEqual(0)
    expect(result.activityTimeZone).toBeTruthy()
    expect(result.note).not.toMatch(/0 messages/i)
    expect(result.note).not.toMatch(/cron/i)
    expect(result.note).toMatch(/today|this week/i)
  })
})

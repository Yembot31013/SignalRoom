import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { resetEnvCache } from '@/lib/env'
import { resetKvForTests } from '@/lib/kv'

vi.mock('@/lib/agent/evaluate-member', () => ({
  evaluateMemberMind: vi.fn(async (input: { member: { id: string } }) => {
    const { getMember, saveMember } = await import('@/lib/repos')
    const { nowIso } = await import('@/lib/schemas')
    const member = await getMember(input.member.id)
    if (!member) {
      return {
        memberId: input.member.id,
        skipped: true,
        skipReason: 'missing',
        aiMindCategory: 'passive',
        status: 'passive',
        aiMindThought: '',
        reasoning: '',
        intentScore: 0,
      }
    }
    const stamped = nowIso()
    await saveMember({
      ...member,
      status: 'high-intent',
      aiMindCategory: 'should-reach',
      aiMindThought: 'Live signal looks strong.',
      reasoning: 'Mock live evaluate',
      intentScore: 84,
      proposedDraft: 'Hi — saw your post. Worth a quick chat?',
      aiMindUpdatedAt: stamped,
      needsMindReview: false,
    })
    return {
      memberId: member.id,
      aiMindCategory: 'should-reach',
      status: 'high-intent',
      aiMindThought: 'Live signal looks strong.',
      reasoning: 'Mock live evaluate',
      intentScore: 84,
      proposedDraft: 'Hi — saw your post. Worth a quick chat?',
    }
  }),
}))

import { evaluateLiveGroupSpeaker } from '@/lib/channels/live-member-evaluate'
import { getMember, saveListener, saveMember } from '@/lib/repos'
import type { Listener } from '@/lib/schemas'

function baseListener(): Listener {
  return {
    id: 'lsn_1',
    workspaceId: 'ws_1',
    slug: 'fleet',
    name: 'Fleet listen',
    status: 'active',
    channel: 'whatsapp',
    groupName: 'Lagos Ops',
    purposePrompt: 'fleet operators',
    avoidAdmins: true,
    activeStreamId: null,
    createdAt: '2026-10-06T10:00:00.000Z',
    updatedAt: '2026-10-06T10:00:00.000Z',
  }
}

describe('evaluateLiveGroupSpeaker', () => {
  beforeEach(() => {
    process.env.APP_MODE = 'demo'
    resetEnvCache()
    resetKvForTests()
  })

  afterEach(() => {
    resetKvForTests()
    resetEnvCache()
  })

  it('evaluates and adds a should-reach speaker to Mind', async () => {
    await saveListener(baseListener())
    await saveMember({
      id: 'mem_1',
      workspaceId: 'ws_1',
      listenerId: 'lsn_1',
      channelUserId: '2348012345678',
      name: 'Ada',
      company: '',
      messagesCount: 2,
      status: 'passive',
      aiMindCategory: 'passive',
      aiMindThought: '',
      inMind: false,
      needsMindReview: true,
      lastSnippet: 'Need dispatch software for my fleet',
      reasoning: '',
      messages: [
        {
          id: 'm1',
          text: 'Need dispatch software for my fleet',
          time: '2026-10-15T10:00:00.000Z',
          direction: 'received',
        },
      ],
    })

    const result = await evaluateLiveGroupSpeaker('mem_1')
    expect(result.ran).toBe(true)
    expect(result.addedToMind).toBe(true)
    const member = await getMember('mem_1')
    expect(member?.inMind).toBe(true)
    expect(member?.mindAddedAt).toBeTruthy()
    expect(member?.aiMindCategory).toBe('should-reach')
  })

  it('skips already-reached speakers', async () => {
    await saveListener(baseListener())
    await saveMember({
      id: 'mem_2',
      workspaceId: 'ws_1',
      listenerId: 'lsn_1',
      channelUserId: '2348099999999',
      name: 'Ben',
      company: '',
      messagesCount: 1,
      status: 'reached-out',
      aiMindCategory: 'already-reached',
      aiMindThought: 'Sent',
      inMind: false,
      lastSnippet: 'hi',
      reasoning: '',
      messages: [],
    })
    const result = await evaluateLiveGroupSpeaker('mem_2')
    expect(result).toMatchObject({ ran: false, skipped: 'already_reached' })
  })

  it('ignores speakers with non-sendable WA handles (no Mind, no LLM)', async () => {
    await saveListener(baseListener())
    await saveMember({
      id: 'mem_3',
      workspaceId: 'ws_1',
      listenerId: 'lsn_1',
      channelUserId: '19383003619447',
      name: 'Mrs.O',
      company: '',
      messagesCount: 1,
      status: 'evaluating',
      aiMindCategory: 'should-reach',
      aiMindThought: 'Looks like a fleet hire post',
      inMind: true,
      needsMindReview: true,
      proposedDraft: 'Hi Mrs.O…',
      outreachDirection: 'Mrs.O + fleet',
      lastSnippet: 'Dispatch Rider needed. Call or WhatsApp: 080',
      reasoning: 'junk id',
      messages: [],
    })

    const result = await evaluateLiveGroupSpeaker('mem_3')
    expect(result).toMatchObject({ ran: false, skipped: 'not_sendable' })
    const member = await getMember('mem_3')
    expect(member?.inMind).toBe(false)
    expect(member?.needsMindReview).toBe(false)
  })

  it('upgrades a junk handle when a real phone appears in the post', async () => {
    await saveListener(baseListener())
    await saveMember({
      id: 'mem_4',
      workspaceId: 'ws_1',
      listenerId: 'lsn_1',
      channelUserId: '19383003619447',
      name: 'Mrs.O',
      company: '',
      messagesCount: 1,
      status: 'passive',
      aiMindCategory: 'passive',
      aiMindThought: '',
      inMind: false,
      needsMindReview: true,
      lastSnippet: 'Dispatch Rider needed. Call or WhatsApp: 08012345678',
      reasoning: '',
      messages: [
        {
          id: 'm1',
          text: 'Dispatch Rider needed. Call or WhatsApp: 08012345678',
          time: '2026-10-15T10:00:00.000Z',
          direction: 'received',
        },
      ],
    })

    const result = await evaluateLiveGroupSpeaker('mem_4')
    expect(result.ran).toBe(true)
    expect(result.addedToMind).toBe(true)
    const member = await getMember('mem_4')
    expect(member?.channelUserId).toBe('2348012345678')
    expect(member?.inMind).toBe(true)
  })
})

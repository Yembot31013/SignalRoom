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

  it('refreshes inbox context when already outreached instead of re-pitching', async () => {
    await saveListener(baseListener())
    const { saveLead } = await import('@/lib/repos')
    await saveLead({
      id: 'lead_ben',
      workspaceId: 'ws_1',
      listenerId: 'lsn_1',
      name: 'Ben',
      role: '',
      company: '',
      bio: '',
      source: 'whatsapp',
      listenerName: 'Fleet listen',
      channel: 'whatsapp',
      phone: '2348099999999',
      handle: '2348099999999',
      inboxStatus: 'sent',
      threadLabel: 'Sent',
      flaggedAsHot: false,
      preview: 'Hi Ben',
      timestamp: '2026-10-06T10:00:00.000Z',
      unread: false,
      starred: false,
      intentScore: 70,
      dealEstimate: '',
      signalQuote: 'Old post',
      signalContext: '',
      reasons: [],
      currentDraft: '',
      leadApproval: 'approved',
      messages: [],
      notes: [],
      memberId: 'mem_2',
    })
    await saveMember({
      id: 'mem_2',
      workspaceId: 'ws_1',
      listenerId: 'lsn_1',
      channelUserId: '2348099999999',
      name: 'Ben Fleet',
      company: '',
      messagesCount: 2,
      status: 'reached-out',
      aiMindCategory: 'already-reached',
      aiMindThought: 'Sent',
      inMind: false,
      inboxLeadId: 'lead_ben',
      lastSnippet: 'We are available for all Lagos island jobs today',
      reasoning: '',
      messages: [
        {
          id: 'g2',
          text: 'We are available for all Lagos island jobs today',
          time: '2026-10-18T12:00:00.000Z',
          direction: 'received',
        },
      ],
    })
    const result = await evaluateLiveGroupSpeaker('mem_2')
    expect(result).toMatchObject({ ran: true, addedToMind: false, inboxRefreshed: true })
    const { getLead } = await import('@/lib/repos')
    const lead = await getLead('lead_ben')
    expect(lead?.signalQuote).toContain('Lagos island')
    expect(lead?.strategyNotes).toContain('Group signal update')
    expect(lead?.messages).toHaveLength(0)
  })

  it('ignores chatter without rewriting Mind', async () => {
    await saveListener(baseListener())
    await saveMember({
      id: 'mem_chat',
      workspaceId: 'ws_1',
      listenerId: 'lsn_1',
      channelUserId: '2348022222222',
      name: 'Dee',
      company: '',
      messagesCount: 3,
      status: 'high-intent',
      aiMindCategory: 'should-reach',
      aiMindThought: 'Fleet hire post',
      aiMindUpdatedAt: '2026-10-15T10:00:00.000Z',
      intentScore: 80,
      inMind: true,
      needsMindReview: true,
      proposedDraft: 'Keep this draft',
      outreachDirection: 'Fleet',
      evidenceQuote: 'Hiring 4 dispatch riders',
      lastSnippet: 'From where?',
      reasoning: 'prior',
      messages: [
        {
          id: 'm_chat',
          text: 'From where?',
          time: '2026-10-18T11:00:00.000Z',
          direction: 'received',
        },
      ],
    })

    const result = await evaluateLiveGroupSpeaker('mem_chat')
    expect(result).toMatchObject({ ran: false, skipped: 'chatter' })
    const member = await getMember('mem_chat')
    expect(member?.proposedDraft).toBe('Keep this draft')
    expect(member?.aiMindThought).toBe('Fleet hire post')
    expect(member?.needsMindReview).toBe(false)
  })

  it('refreshes an existing Mind card without removing it', async () => {
    await saveListener(baseListener())
    await saveMember({
      id: 'mem_mind',
      workspaceId: 'ws_1',
      listenerId: 'lsn_1',
      channelUserId: '2348011111111',
      name: 'Chi',
      company: '',
      messagesCount: 2,
      status: 'high-intent',
      aiMindCategory: 'should-reach',
      aiMindThought: 'Older take',
      inMind: true,
      mindAddedAt: '2026-10-15T10:00:00.000Z',
      needsMindReview: true,
      proposedDraft: 'Old draft',
      outreachDirection: 'Fleet',
      lastSnippet: 'Need dispatch for 12 riders',
      reasoning: 'prior',
      messages: [
        {
          id: 'm9',
          text: 'Need dispatch for 12 riders',
          time: '2026-10-18T11:00:00.000Z',
          direction: 'received',
        },
      ],
    })

    const result = await evaluateLiveGroupSpeaker('mem_mind')
    expect(result.ran).toBe(true)
    expect(result.addedToMind).toBe(false)
    const member = await getMember('mem_mind')
    expect(member?.inMind).toBe(true)
    expect(member?.aiMindThought).toBe('Live signal looks strong.')
    expect(member?.needsMindReview).toBe(false)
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

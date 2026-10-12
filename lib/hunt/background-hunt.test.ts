import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  cancelBackgroundHunt,
  getBackgroundHuntStatus,
  processHuntJobsTick,
  startBackgroundHunt,
} from '@/lib/hunt/background-hunt'
import {
  appendArchiveMessages,
  emptyMessageArchive,
} from '@/lib/channels/message-archive'
import { resetEnvCache } from '@/lib/env'
import { resetKvForTests } from '@/lib/kv'
import { getListenerHuntJob, getMember, listMembers, saveListener, saveMember } from '@/lib/repos'
import type { Listener } from '@/lib/schemas'

vi.mock('@/lib/agent/evaluate-member', async () => {
  const actual = await vi.importActual<typeof import('@/lib/agent/evaluate-member')>(
    '@/lib/agent/evaluate-member',
  )
  return {
    ...actual,
    evaluateMemberMind: vi.fn(async (input: { member: { id: string }; addToMind?: boolean }) => {
      const { saveMember } = await import('@/lib/repos')
      const { nowIso } = await import('@/lib/schemas')
      const { getMember } = await import('@/lib/repos')
      const member = await getMember(input.member.id)
      if (!member) {
        return {
          memberId: input.member.id,
          skipped: true,
          skipReason: 'not_found',
          aiMindCategory: 'passive',
          status: 'passive',
          aiMindThought: '',
          reasoning: 'missing',
          intentScore: 0,
        }
      }
      const stamped = nowIso()
      const next = await saveMember({
        ...member,
        status: 'high-intent',
        aiMindCategory: 'should-reach',
        aiMindThought: 'Strong fleet signal from hunt test.',
        reasoning: 'Mock evaluate',
        intentScore: 80,
        proposedDraft: 'Hi — saw your fleet dispatch posts. Worth a quick chat?',
        outreachDirection: 'fleet + dispatch pain',
        aiMindUpdatedAt: stamped,
        needsMindReview: false,
        ...(input.addToMind
          ? { inMind: true, mindAddedAt: member.mindAddedAt ?? stamped }
          : {}),
      })
      return {
        memberId: next.id,
        aiMindCategory: next.aiMindCategory,
        status: next.status,
        aiMindThought: next.aiMindThought,
        reasoning: next.reasoning,
        intentScore: next.intentScore ?? 0,
        proposedDraft: next.proposedDraft,
        outreachDirection: next.outreachDirection,
      }
    }),
  }
})

function baseListener(overrides: Partial<Listener> & Pick<Listener, 'id' | 'channel'>): Listener {
  return {
    workspaceId: 'ws_1',
    slug: 'fleet',
    name: 'Fleet listen',
    status: 'active',
    groupName: 'Lagos Ops',
    purposePrompt: 'fleet operators needing dispatch software',
    avoidAdmins: true,
    activeStreamId: null,
    createdAt: '2026-10-06T10:00:00.000Z',
    updatedAt: '2026-10-06T10:00:00.000Z',
    ...overrides,
  }
}

async function seedArchive(listenerId: string) {
  await appendArchiveMessages(
    emptyMessageArchive({
      listenerId,
      workspaceId: 'ws_1',
      channel: 'telegram',
      groupId: '-1001',
    }),
    [
      {
        id: 'tg_1',
        senderId: '101',
        senderName: 'Fleet Ada',
        text: 'Need help with rider dispatch for my logistics fleet',
        sentAt: '2026-10-07T10:00:00.000Z',
      },
      {
        id: 'tg_2',
        senderId: '102',
        senderName: 'Ops Ben',
        text: 'Looking for courier fleet software pricing',
        sentAt: '2026-10-07T10:01:00.000Z',
      },
      {
        id: 'tg_3',
        senderId: '103',
        senderName: 'Quiet Chi',
        text: 'Good morning everyone',
        sentAt: '2026-10-07T10:02:00.000Z',
      },
    ],
  )
}

describe('background hunt', () => {
  beforeEach(() => {
    process.env.APP_MODE = 'demo'
    resetEnvCache()
    resetKvForTests()
  })

  afterEach(() => {
    resetKvForTests()
    resetEnvCache()
  })

  it('queues candidates and evaluates in ticks, adding should-reach to Mind', async () => {
    await saveListener(baseListener({ id: 'lsn_1', channel: 'telegram' }))
    await seedArchive('lsn_1')

    const started = await startBackgroundHunt({
      workspaceId: 'ws_1',
      listenerId: 'lsn_1',
      reason: 'Fill Mind from archive',
      extraQueries: ['fleet', 'dispatch', 'pricing'],
    })
    expect(started.ok).toBe(true)
    if (!started.ok) return
    expect(started.candidateCount).toBeGreaterThanOrEqual(2)

    const tick1 = await processHuntJobsTick({ maxJobs: 1, batchSize: 1 })
    expect(tick1.jobsProcessed).toBe(1)
    expect(tick1.evaluated + tick1.skipped).toBe(1)

    let job = await getListenerHuntJob('lsn_1')
    expect(job?.status).toBe('running')
    expect(job?.cursor).toBe(1)

    // Drain the rest
    for (let i = 0; i < 20; i += 1) {
      job = await getListenerHuntJob('lsn_1')
      if (!job || job.status === 'done' || job.status === 'failed') break
      await processHuntJobsTick({ maxJobs: 1, batchSize: 5 })
    }

    job = await getListenerHuntJob('lsn_1')
    expect(job?.status).toBe('done')
    expect(job?.stats.scanned).toBe(job?.candidates.length)

    const members = await listMembers('lsn_1')
    const inMind = members.filter((row) => row.inMind === true)
    expect(inMind.length).toBeGreaterThanOrEqual(1)
    expect(inMind[0]?.mindAddedAt).toBeTruthy()
    expect(inMind[0]?.aiMindUpdatedAt).toBeTruthy()
  })

  it('skips members already in Mind when building the queue', async () => {
    await saveListener(baseListener({ id: 'lsn_1', channel: 'telegram' }))
    await seedArchive('lsn_1')
    await saveMember({
      id: 'mem_existing',
      workspaceId: 'ws_1',
      listenerId: 'lsn_1',
      channelUserId: '101',
      name: 'Fleet Ada',
      company: '',
      messagesCount: 1,
      status: 'high-intent',
      aiMindCategory: 'should-reach',
      aiMindThought: 'Already reviewed',
      inMind: true,
      mindAddedAt: '2026-10-07T09:00:00.000Z',
      lastSnippet: 'Need help with rider dispatch',
      reasoning: '',
      messages: [],
    })

    const started = await startBackgroundHunt({
      workspaceId: 'ws_1',
      listenerId: 'lsn_1',
      reason: 'Hunt again',
      extraQueries: ['fleet', 'dispatch'],
    })
    expect(started.ok).toBe(true)
    if (!started.ok) return
    const job = await getListenerHuntJob('lsn_1')
    expect(job?.candidates.every((row) => row.handle !== '101')).toBe(true)
  })

  it('replaces an active hunt by default and supports cancel', async () => {
    await saveListener(baseListener({ id: 'lsn_1', channel: 'telegram' }))
    await seedArchive('lsn_1')

    const first = await startBackgroundHunt({
      workspaceId: 'ws_1',
      listenerId: 'lsn_1',
      reason: 'First hunt',
      extraQueries: ['fleet'],
    })
    expect(first.ok).toBe(true)
    if (!first.ok) return

    const second = await startBackgroundHunt({
      workspaceId: 'ws_1',
      listenerId: 'lsn_1',
      reason: 'Second hunt',
      extraQueries: ['dispatch', 'pricing'],
    })
    expect(second.ok).toBe(true)
    if (!second.ok) return
    expect(second.replacedJobId).toBe(first.jobId)
    expect(second.jobId).not.toBe(first.jobId)

    const cancelled = await cancelBackgroundHunt('lsn_1')
    expect(cancelled.ok).toBe(true)
    const status = await getBackgroundHuntStatus('lsn_1')
    expect(status.job?.status).toBe('cancelled')
  })

  it('preserves mindAddedAt across later Mind updates', async () => {
    await saveListener(baseListener({ id: 'lsn_1', channel: 'telegram' }))
    const addedAt = '2026-10-07T08:00:00.000Z'
    await saveMember({
      id: 'mem_1',
      workspaceId: 'ws_1',
      listenerId: 'lsn_1',
      channelUserId: '101',
      name: 'Ada',
      company: '',
      messagesCount: 2,
      status: 'high-intent',
      aiMindCategory: 'should-reach',
      aiMindThought: 'Strong signal',
      inMind: true,
      mindAddedAt: addedAt,
      aiMindUpdatedAt: addedAt,
      lastSnippet: 'Need dispatch help',
      reasoning: '',
      messages: [
        {
          id: 'm1',
          text: 'Need help with rider dispatch for my logistics fleet',
          time: '2026-10-07T08:00:00.000Z',
          direction: 'received',
        },
      ],
    })

    const { evaluateMemberMind } = await import('@/lib/agent/evaluate-member')
    const member = await getMember('mem_1')
    expect(member).toBeTruthy()
    await evaluateMemberMind({ member: member!, addToMind: true, force: true })
    const latest = await getMember('mem_1')
    expect(latest?.mindAddedAt).toBe(addedAt)
    expect(latest?.aiMindUpdatedAt).not.toBe(addedAt)
  })
})

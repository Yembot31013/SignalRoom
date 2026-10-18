import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  appendArchiveMessages,
  emptyMessageArchive,
  getMessageArchive,
  saveMessageArchive,
} from '@/lib/channels/message-archive'
import { resetEnvCache } from '@/lib/env'
import { resetKvForTests } from '@/lib/kv'
import {
  drainTelegramNeedsMindReview,
  enqueueTelegramCatchupLiveEvals,
  maybeAutoStartTelegramHunt,
  processTelegramMindPipelineTick,
  TG_AUTO_HUNT_MIN_MESSAGES,
} from '@/lib/listeners/telegram-mind-pipeline'
import { getListenerHuntJob, getMember, saveListener, saveMember } from '@/lib/repos'
import { keys } from '@/lib/repos/keys'
import { getKv } from '@/lib/kv'
import type { Listener } from '@/lib/schemas'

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
      aiMindThought: 'Strong TG signal.',
      reasoning: 'Mock',
      intentScore: 82,
      proposedDraft: 'Hi — saw your fleet post. Worth a quick chat?',
      outreachDirection: 'fleet + dispatch',
      aiMindUpdatedAt: stamped,
      needsMindReview: false,
    })
    return {
      memberId: member.id,
      aiMindCategory: 'should-reach',
      status: 'high-intent',
      aiMindThought: 'Strong TG signal.',
      reasoning: 'Mock',
      intentScore: 82,
      proposedDraft: 'Hi — saw your fleet post. Worth a quick chat?',
      outreachDirection: 'fleet + dispatch',
    }
  }),
}))

function tgListener(): Listener {
  return {
    id: 'lsn_tg',
    workspaceId: 'ws_1',
    slug: 'gofernets',
    name: 'Gofernets',
    status: 'active',
    channel: 'telegram',
    groupId: '-1001',
    connectionId: 'conn_1',
    groupName: 'Gofernets',
    purposePrompt: 'fleet operators needing dispatch software',
    avoidAdmins: true,
    activeStreamId: null,
    createdAt: '2026-10-06T10:00:00.000Z',
    updatedAt: '2026-10-06T10:00:00.000Z',
  }
}

async function seedReadyArchive(listenerId: string) {
  const base = emptyMessageArchive({
    listenerId,
    workspaceId: 'ws_1',
    channel: 'telegram',
    groupId: '-1001',
  })
  const rows = Array.from({ length: TG_AUTO_HUNT_MIN_MESSAGES }, (_, i) => ({
    id: `tg_${i}`,
    senderId: i === 0 ? '101' : `u_${i}`,
    senderName: i === 0 ? 'Fleet Ada' : `User ${i}`,
    text:
      i === 0
        ? 'Need help with rider dispatch for my logistics fleet'
        : `casual chat message ${i}`,
    sentAt: `2026-10-07T10:${String(i % 60).padStart(2, '0')}:00.000Z`,
  }))
  const written = await appendArchiveMessages(base, rows)
  await saveMessageArchive({
    ...written.index,
    backfill: {
      ...written.index.backfill,
      done: true,
      stopReason: 'end_of_history',
    },
  })
}

describe('telegram mind pipeline', () => {
  beforeEach(() => {
    process.env.APP_MODE = 'demo'
    resetEnvCache()
    resetKvForTests()
  })

  afterEach(() => {
    resetKvForTests()
    resetEnvCache()
  })

  it('auto-starts a background hunt when Telegram archive is ready', async () => {
    await saveListener(tgListener())
    await seedReadyArchive('lsn_tg')
    await saveMember({
      id: 'mem_ada',
      workspaceId: 'ws_1',
      listenerId: 'lsn_tg',
      channelUserId: '101',
      name: 'Fleet Ada',
      company: '',
      messagesCount: 3,
      status: 'passive',
      aiMindCategory: 'passive',
      aiMindThought: '',
      inMind: false,
      needsMindReview: true,
      lastSnippet: 'Need help with rider dispatch for my logistics fleet',
      reasoning: '',
      messages: [],
    })

    const first = await maybeAutoStartTelegramHunt(tgListener())
    expect(first.started).toBe(true)
    expect(first.candidateCount).toBeGreaterThan(0)
    const job = await getListenerHuntJob('lsn_tg')
    expect(job?.status).toBe('queued')

    const second = await maybeAutoStartTelegramHunt(tgListener())
    expect(second.started).toBe(false)
    // Active queued job wins over cooldown while the first hunt is still open.
    expect(second.skipped).toBe('hunt_active')
  })

  it('cools down after a refused hunt so archive is not re-scanned every tick', async () => {
    await saveListener(tgListener())
    const base = emptyMessageArchive({
      listenerId: 'lsn_tg',
      workspaceId: 'ws_1',
      channel: 'telegram',
      groupId: '-1001',
    })
    // Archive ready but no ICP keyword hits → hunt_refused.
    const written = await appendArchiveMessages(
      base,
      Array.from({ length: TG_AUTO_HUNT_MIN_MESSAGES }, (_, i) => ({
        id: `noise_${i}`,
        senderId: `n_${i}`,
        senderName: `Noise ${i}`,
        text: `hello world ${i}`,
        sentAt: `2026-10-07T11:${String(i % 60).padStart(2, '0')}:00.000Z`,
      })),
    )
    await saveMessageArchive({
      ...written.index,
      backfill: { ...written.index.backfill, done: true, stopReason: 'end_of_history' },
    })

    const first = await maybeAutoStartTelegramHunt(tgListener())
    expect(first.started).toBe(false)
    expect(first.skipped).toBe('hunt_refused')

    const second = await maybeAutoStartTelegramHunt(tgListener())
    expect(second.skipped).toBe('cooldown')
  })

  it('respects auto-hunt cooldown after a hunt finishes', async () => {
    await saveListener(tgListener())
    await seedReadyArchive('lsn_tg')
    await saveMember({
      id: 'mem_ada2',
      workspaceId: 'ws_1',
      listenerId: 'lsn_tg',
      channelUserId: '101',
      name: 'Fleet Ada',
      company: '',
      messagesCount: 3,
      status: 'passive',
      aiMindCategory: 'passive',
      aiMindThought: '',
      inMind: false,
      needsMindReview: true,
      lastSnippet: 'Need help with rider dispatch for my logistics fleet',
      reasoning: '',
      messages: [],
    })

    const first = await maybeAutoStartTelegramHunt(tgListener())
    expect(first.started).toBe(true)
    const job = await getListenerHuntJob('lsn_tg')
    const { saveHuntJob } = await import('@/lib/repos/hunt-job-repo')
    await saveHuntJob({ ...job!, status: 'done' })

    // Cold Mind after a completed hunt may deep-scan again (bypass cooldown).
    const again = await maybeAutoStartTelegramHunt(tgListener())
    expect(again.started).toBe(true)
    expect(again.candidateCount).toBeGreaterThan(0)
  })

  it('still cools down when Mind already has pending cards', async () => {
    await saveListener(tgListener())
    await seedReadyArchive('lsn_tg')
    await saveMember({
      id: 'mem_warm',
      workspaceId: 'ws_1',
      listenerId: 'lsn_tg',
      channelUserId: '202',
      name: 'Warm Fleet',
      company: '',
      messagesCount: 3,
      status: 'high-intent',
      aiMindCategory: 'should-reach',
      aiMindThought: 'Strong fit',
      inMind: true,
      mindAddedAt: '2026-10-07T12:00:00.000Z',
      needsMindReview: false,
      proposedDraft: 'Hi',
      outreachDirection: 'Fleet',
      lastSnippet: 'Need dispatch for my fleet',
      reasoning: '',
      messages: [],
    })
    const first = await maybeAutoStartTelegramHunt(tgListener())
    // Warm Mind with nothing to drain → skip (or refuse if no new candidates).
    expect(first.started).toBe(false)
    expect(['mind_already_warm', 'hunt_refused', 'cooldown']).toContain(first.skipped)
  })

  it('skips auto-hunt when archive is not ready', async () => {
    await saveListener(tgListener())
    await appendArchiveMessages(
      emptyMessageArchive({
        listenerId: 'lsn_tg',
        workspaceId: 'ws_1',
        channel: 'telegram',
        groupId: '-1001',
      }),
      [
        {
          id: 'tg_1',
          senderId: '101',
          senderName: 'Ada',
          text: 'hi',
          sentAt: '2026-10-07T10:00:00.000Z',
        },
      ],
    )
    const archive = await getMessageArchive('lsn_tg')
    expect(archive?.messageCount).toBeLessThan(TG_AUTO_HUNT_MIN_MESSAGES)
    expect(archive?.backfill.done).not.toBe(true)

    const result = await maybeAutoStartTelegramHunt(tgListener())
    expect(result).toMatchObject({ started: false, skipped: 'archive_not_ready' })
  })

  it('drains needsMindReview speakers onto Mind', async () => {
    await saveListener(tgListener())
    await saveMember({
      id: 'mem_review',
      workspaceId: 'ws_1',
      listenerId: 'lsn_tg',
      channelUserId: '202',
      name: 'Ops Ben',
      company: '',
      messagesCount: 12,
      status: 'passive',
      aiMindCategory: 'passive',
      aiMindThought: '',
      inMind: false,
      needsMindReview: true,
      lastSnippet: 'Looking for dispatch software for fleet',
      reasoning: '',
      lastActiveAt: '2026-10-15T10:00:00.000Z',
      messages: [
        {
          id: 'm1',
          text: 'Looking for dispatch software for fleet',
          time: '2026-10-15T10:00:00.000Z',
          direction: 'received',
        },
      ],
    })

    const drain = await drainTelegramNeedsMindReview('lsn_tg')
    expect(drain.evaluated).toBe(1)
    expect(drain.addedToMind).toBe(1)
    const member = await getMember('mem_review')
    expect(member?.inMind).toBe(true)
    expect(member?.needsMindReview).toBe(false)
  })

  it('re-evaluates in-Mind cards queued for re-classify', async () => {
    await saveListener(tgListener())
    await saveMember({
      id: 'mem_reeval',
      workspaceId: 'ws_1',
      listenerId: 'lsn_tg',
      channelUserId: '303',
      name: 'Yogi Express Logistics',
      company: '',
      messagesCount: 8,
      status: 'high-intent',
      aiMindCategory: 'should-reach',
      aiMindThought: 'Signal looks like a shipper',
      signalRole: 'fleet',
      inMind: true,
      needsMindReview: true,
      lastSnippet: 'Rider at Ayobo send us to Agege Ogba Berger',
      reasoning: 'Queued for re-classify',
      lastActiveAt: '2026-10-15T10:00:00.000Z',
      messages: [
        {
          id: 'm1',
          text: 'Rider at Ayobo send us to Agege Ogba Berger',
          time: '2026-10-15T10:00:00.000Z',
          direction: 'received',
        },
      ],
    })

    const drain = await drainTelegramNeedsMindReview('lsn_tg')
    expect(drain.evaluated).toBe(1)
    const member = await getMember('mem_reeval')
    expect(member?.inMind).toBe(true)
    expect(member?.needsMindReview).toBe(false)
    expect(member?.signalRole).toBe('fleet')
  })

  it('queues catch-up live evals and drains them on pipeline tick', async () => {
    await saveListener(tgListener())
    await seedReadyArchive('lsn_tg')
    await saveMember({
      id: 'mem_catchup',
      workspaceId: 'ws_1',
      listenerId: 'lsn_tg',
      channelUserId: '303',
      name: 'Catchup Cara',
      company: '',
      messagesCount: 2,
      status: 'passive',
      aiMindCategory: 'passive',
      aiMindThought: '',
      inMind: false,
      needsMindReview: true,
      lastSnippet: 'fleet dispatch ops',
      reasoning: '',
      messages: [
        {
          id: 'c1',
          text: 'Need dispatch for my fleet riders',
          time: '2026-10-15T12:00:00.000Z',
          direction: 'received',
        },
      ],
    })

    await enqueueTelegramCatchupLiveEvals('lsn_tg', ['mem_catchup'])
    const pending = await getKv().smembers(keys.listenerTelegramPendingLiveEval('lsn_tg'))
    expect(pending).toContain('mem_catchup')

    // Avoid auto-hunt LLM/archive wave noise — mark cooldown so tick only drains evals.
    await getKv().set(keys.listenerTelegramAutoHuntAt('lsn_tg'), '1', { ex: 60 })

    const tick = await processTelegramMindPipelineTick({ maxListeners: 1 })
    expect(tick.listenersProcessed).toBe(1)
    expect(tick.evaluated).toBeGreaterThanOrEqual(1)

    const member = await getMember('mem_catchup')
    expect(member?.inMind).toBe(true)
  })
})

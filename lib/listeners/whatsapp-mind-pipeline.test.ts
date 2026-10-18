import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  appendArchiveMessages,
  emptyMessageArchive,
  saveMessageArchive,
} from '@/lib/channels/message-archive'
import { resetEnvCache } from '@/lib/env'
import { getKv, resetKvForTests } from '@/lib/kv'
import {
  drainWhatsAppNeedsMindReview,
  maybeAutoStartWhatsAppHunt,
  promoteOrphanShouldReach,
  WA_AUTO_HUNT_MIN_MESSAGES,
} from '@/lib/listeners/whatsapp-mind-pipeline'
import { getListenerHuntJob, getMember, saveListener, saveMember } from '@/lib/repos'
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
      aiMindThought: 'Strong WA signal.',
      reasoning: 'Mock',
      intentScore: 84,
      proposedDraft: 'Hi — saw your fleet post. Worth a quick chat?',
      outreachDirection: 'fleet + dispatch',
      aiMindUpdatedAt: stamped,
      needsMindReview: false,
    })
    return {
      memberId: member.id,
      aiMindCategory: 'should-reach',
      status: 'high-intent',
      aiMindThought: 'Strong WA signal.',
      reasoning: 'Mock',
      intentScore: 84,
      proposedDraft: 'Hi — saw your fleet post. Worth a quick chat?',
      outreachDirection: 'fleet + dispatch',
    }
  }),
}))

function waListener(): Listener {
  return {
    id: 'lsn_wa',
    workspaceId: 'ws_1',
    slug: 'gofernets-jobs',
    name: 'Gofernets Jobs',
    status: 'active',
    channel: 'whatsapp',
    groupId: '120363@g.us',
    groupName: 'Gofernets Jobs',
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
    channel: 'whatsapp',
    groupId: '120363@g.us',
  })
  const rows = Array.from({ length: WA_AUTO_HUNT_MIN_MESSAGES }, (_, i) => ({
    id: `wa_${i}`,
    senderId: i === 0 ? '2348012345678' : `234800000${String(i).padStart(4, '0')}`,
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

describe('whatsapp mind pipeline', () => {
  beforeEach(() => {
    process.env.APP_MODE = 'demo'
    resetEnvCache()
    resetKvForTests()
  })

  afterEach(() => {
    resetKvForTests()
    resetEnvCache()
  })

  it('auto-starts a deep archive hunt when WhatsApp history is ready', async () => {
    await saveListener(waListener())
    await seedReadyArchive('lsn_wa')
    await saveMember({
      id: 'mem_ada',
      workspaceId: 'ws_1',
      listenerId: 'lsn_wa',
      channelUserId: '2348012345678',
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
      messages: [
        {
          id: 'm1',
          text: 'Need help with rider dispatch for my logistics fleet',
          time: '2026-10-07T10:00:00.000Z',
          direction: 'received',
        },
      ],
    })

    const first = await maybeAutoStartWhatsAppHunt(waListener())
    expect(first.started).toBe(true)
    expect(first.candidateCount).toBeGreaterThan(0)
    const job = await getListenerHuntJob('lsn_wa')
    expect(job?.status).toBe('queued')
  })

  it('promotes orphan should-reach cards into Mind', async () => {
    await saveListener(waListener())
    await saveMember({
      id: 'mem_orphan',
      workspaceId: 'ws_1',
      listenerId: 'lsn_wa',
      channelUserId: '2348099999999',
      name: 'ADL Express',
      company: '',
      messagesCount: 4,
      status: 'high-intent',
      aiMindCategory: 'should-reach',
      aiMindThought: 'Looks like a courier brand',
      inMind: false,
      needsMindReview: false,
      proposedDraft: 'Hi ADL…',
      outreachDirection: 'Fleet',
      lastSnippet: 'Mile 2 to Ikorodu DM best price',
      reasoning: 'prior',
      messages: [],
    })

    const result = await promoteOrphanShouldReach('lsn_wa')
    expect(result.promoted).toBe(1)
    const member = await getMember('mem_orphan')
    expect(member?.inMind).toBe(true)
  })

  it('drains needsMindReview speakers into Mind', async () => {
    await saveListener(waListener())
    await saveMember({
      id: 'mem_rev',
      workspaceId: 'ws_1',
      listenerId: 'lsn_wa',
      channelUserId: '2348088888888',
      name: 'Chi Fleet',
      company: '',
      messagesCount: 2,
      status: 'passive',
      aiMindCategory: 'passive',
      aiMindThought: '',
      inMind: false,
      needsMindReview: true,
      lastSnippet: 'Need dispatch for 12 riders',
      reasoning: '',
      messages: [
        {
          id: 'm2',
          text: 'Need dispatch for 12 riders',
          time: '2026-10-18T11:00:00.000Z',
          direction: 'received',
        },
      ],
    })

    const drain = await drainWhatsAppNeedsMindReview('lsn_wa', { maxEvals: 3 })
    expect(drain.evaluated).toBeGreaterThanOrEqual(1)
    expect(drain.addedToMind).toBeGreaterThanOrEqual(1)
    const member = await getMember('mem_rev')
    expect(member?.inMind).toBe(true)
    expect(member?.needsMindReview).toBe(false)
  })

  it('ignores non-whatsapp listeners', async () => {
    const result = await maybeAutoStartWhatsAppHunt({
      ...waListener(),
      channel: 'telegram',
    })
    expect(result).toMatchObject({ started: false, skipped: 'not_whatsapp' })
    expect(await getKv().smembers('queue:whatsapp:mind-pipeline')).toHaveLength(0)
  })
})

import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import {
  appendArchiveMessages,
  emptyMessageArchive,
} from '@/lib/channels/message-archive'
import {
  hydrateMemberFromArchive,
  pickEvidenceQuote,
  pickEvidenceSnippets,
} from '@/lib/channels/hydrate-member-archive'
import { resetEnvCache } from '@/lib/env'
import { resetKvForTests } from '@/lib/kv'
import { getMember, saveMember } from '@/lib/repos'

describe('hydrateMemberFromArchive', () => {
  beforeEach(() => {
    process.env.APP_MODE = 'demo'
    resetEnvCache()
    resetKvForTests()
  })

  afterEach(() => {
    resetKvForTests()
    resetEnvCache()
  })

  it('pulls this sender’s archive rows by handle onto a thin roster card', async () => {
    await appendArchiveMessages(
      emptyMessageArchive({
        listenerId: 'lsn_1',
        workspaceId: 'ws_1',
        channel: 'telegram',
        groupId: '-1001',
      }),
      [
        {
          id: 'a1',
          senderId: '101',
          senderName: 'Ada',
          text: 'Looking for dispatch software for my fleet ops in Lagos',
          sentAt: '2026-10-01T10:00:00.000Z',
        },
        {
          id: 'a2',
          senderId: '101',
          senderName: 'Ada',
          text: 'Anyone hire riders for mainland routes this week?',
          sentAt: '2026-10-02T10:00:00.000Z',
        },
        {
          id: 'b1',
          senderId: '999',
          senderName: 'Other',
          text: 'unrelated',
          sentAt: '2026-10-03T10:00:00.000Z',
        },
      ],
    )

    await saveMember({
      id: 'mem_1',
      workspaceId: 'ws_1',
      listenerId: 'lsn_1',
      channelUserId: '101',
      name: 'Ada',
      company: '',
      messagesCount: 1,
      status: 'passive',
      aiMindCategory: 'passive',
      aiMindThought: '',
      lastSnippet: 'Anyone hire riders for mainland routes this week?',
      reasoning: '',
      messages: [
        {
          id: 'a2',
          text: 'Anyone hire riders for mainland routes this week?',
          time: '2026-10-02T10:00:00.000Z',
          direction: 'received',
        },
      ],
    })

    const hydrated = await hydrateMemberFromArchive((await getMember('mem_1'))!, {
      minCached: 8,
      limit: 40,
    })
    expect(hydrated.messages.length).toBeGreaterThanOrEqual(2)
    expect(hydrated.messages.some((row) => row.id === 'a1')).toBe(true)
    expect(hydrated.messages.every((row) => row.id !== 'b1')).toBe(true)
  })
})

describe('pickEvidenceQuote', () => {
  it('prefers an explicit LLM quote, else a pain-heavy line', () => {
    expect(
      pickEvidenceQuote(
        [
          {
            id: '1',
            text: 'gm everyone',
            time: 't1',
            direction: 'received',
          },
          {
            id: '2',
            text: 'Need dispatch help for my Lagos fleet riders ASAP',
            time: 't2',
            direction: 'received',
          },
        ],
        null,
      ),
    ).toMatch(/dispatch help/i)

    expect(
      pickEvidenceQuote(
        [
          {
            id: '1',
            text: 'Need dispatch help for my Lagos fleet riders ASAP',
            time: 't1',
            direction: 'received',
          },
        ],
        'Exact quote from model',
      ),
    ).toBe('Exact quote from model')
  })

  it('skips the hero when building support snippets', () => {
    const hero = 'Need dispatch help for my Lagos fleet riders ASAP'
    const support = pickEvidenceSnippets(
      [
        { id: '1', text: hero, time: 't1', direction: 'received' },
        {
          id: '2',
          text: 'We hire riders every week on the mainland',
          time: 't2',
          direction: 'received',
        },
      ],
      hero,
      4,
    )
    expect(support).toHaveLength(1)
    expect(support[0]).toMatch(/hire riders/i)
  })
})

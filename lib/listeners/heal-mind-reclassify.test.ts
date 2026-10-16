import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { GroupMember, Listener } from '@/lib/schemas'
import { healMindMisclassifications } from './heal-mind-reclassify'

vi.mock('@/lib/repos', () => ({
  saveMember: vi.fn(async (member: GroupMember) => member),
}))

import { saveMember } from '@/lib/repos'

function baseMember(overrides: Partial<GroupMember> = {}): GroupMember {
  return {
    id: 'm1',
    listenerId: 'l1',
    workspaceId: 'w1',
    channelUserId: '123',
    name: 'Test',
    company: '',
    role: '',
    status: 'high-intent',
    aiMindCategory: 'should-reach',
    lastSnippet: 'Ikeja to VI',
    reasoning: '',
    messagesCount: 1,
    messages: [],
    inMind: true,
    ...overrides,
  } as GroupMember
}

function tgListener(): Listener {
  return {
    id: 'l1',
    workspaceId: 'w1',
    channel: 'telegram',
    name: 'Gofernets™',
  } as Listener
}

describe('healMindMisclassifications', () => {
  beforeEach(() => {
    vi.mocked(saveMember).mockClear()
  })

  it('removes management-style names from Mind', async () => {
    const members = [
      baseMember({
        id: 'mgmt',
        name: 'Gofernets Management',
        lastSnippet: 'Please come to my DM',
        aiMindThought: 'Signal looks like a shipper',
      }),
    ]
    const next = await healMindMisclassifications(tgListener(), members)
    expect(next[0]?.status).toBe('excluded')
    expect(next[0]?.inMind).toBe(false)
  })

  it('blacklists group welcome/onboarding staff posts', async () => {
    const welcome =
      '🌟 Welcome to Gofernets Lagos, Bya Beauty Concept! To start receiving delivery jobs, follow these steps: 1️⃣ Install App 2️⃣ Onboard: Upload your ID and vehicle docs. Need Help? Message support'
    const members = [
      baseMember({
        id: 'staff',
        name: 'Princess Uche',
        lastSnippet: welcome,
        signalRole: 'fleet',
        aiMindThought: 'Updating analysis — this looks like a logistics/ops brand',
      }),
    ]
    const next = await healMindMisclassifications(tgListener(), members)
    expect(next[0]?.status).toBe('excluded')
    expect(next[0]?.inMind).toBe(false)
    expect(next[0]?.reasoning).toMatch(/staff|welcome/i)
  })

  it('pulls stuck Updating-analysis fleet brands off Mind for re-eval', async () => {
    const members = [
      baseMember({
        id: 'fleet',
        name: 'Yogi Express Logistics',
        lastSnippet: 'Rider at Ayobo send us to Agege Ogba Berger',
        signalRole: 'shipper',
        aiMindThought: 'Signal looks like a shipper',
        proposedDraft: 'Hi, need a courier?',
      }),
    ]
    const next = await healMindMisclassifications(tgListener(), members)
    expect(next[0]?.signalRole).toBe('fleet')
    expect(next[0]?.needsMindReview).toBe(true)
    expect(next[0]?.inMind).toBe(false)
    expect(next[0]?.proposedDraft).toBeUndefined()
  })

  it('drops shippers with fake courier-intro drafts off Mind', async () => {
    const members = [
      baseMember({
        id: 'ship',
        name: 'Pamela',
        lastSnippet: 'Ojota to Shomolu',
        signalRole: 'shipper',
        aiMindThought: 'Signal looks like a shipper',
        proposedDraft: 'Happy to help connect you with a reliable courier',
      }),
    ]
    const next = await healMindMisclassifications(tgListener(), members)
    expect(next[0]?.inMind).toBe(false)
    expect(next[0]?.aiMindCategory).toBe('cant-reach-yet')
  })

  it('leaves WhatsApp listeners untouched', async () => {
    const wa = { ...tgListener(), channel: 'whatsapp' as const }
    const members = [baseMember({ name: 'Gofernets Management' })]
    const next = await healMindMisclassifications(wa, members)
    expect(next).toEqual(members)
    expect(saveMember).not.toHaveBeenCalled()
  })
})

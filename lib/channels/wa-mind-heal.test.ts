import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { resetEnvCache } from '@/lib/env'
import { resetKvForTests } from '@/lib/kv'
import { healWhatsAppMindMember } from '@/lib/channels/wa-mind-heal'
import { getMember, saveMember } from '@/lib/repos'

describe('healWhatsAppMindMember', () => {
  beforeEach(() => {
    process.env.APP_MODE = 'demo'
    resetEnvCache()
    resetKvForTests()
  })

  afterEach(() => {
    resetKvForTests()
    resetEnvCache()
  })

  it('demotes Mind when handle is not sendable and no phone in text', async () => {
    await saveMember({
      id: 'mem_heal_1',
      workspaceId: 'ws_1',
      listenerId: 'lsn_1',
      channelUserId: '19383003619447',
      name: 'Mrs.O',
      company: '',
      messagesCount: 1,
      status: 'high-intent',
      aiMindCategory: 'should-reach',
      aiMindThought: 'fleet hire',
      inMind: true,
      needsMindReview: false,
      lastSnippet: 'Call or WhatsApp: 080',
      reasoning: '',
      messages: [],
    })

    const healed = await healWhatsAppMindMember((await getMember('mem_heal_1'))!)
    expect(healed.inMind).toBe(false)
    expect(healed.channelUserId).toBe('19383003619447')
  })

  it('rewrites channelUserId when a real phone is in the snippet', async () => {
    await saveMember({
      id: 'mem_heal_2',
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
      lastSnippet: 'WhatsApp me on 08012345678',
      reasoning: '',
      messages: [],
    })

    const healed = await healWhatsAppMindMember((await getMember('mem_heal_2'))!)
    expect(healed.channelUserId).toBe('2348012345678')
  })
})

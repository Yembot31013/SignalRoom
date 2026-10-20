import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import {
  hasSystemInitiatedDm,
  recordSystemDirectSend,
  resolveSystemInitiatedLead,
  wasInitiatedBySystem,
} from '@/lib/channels/system-dm'
import { resetEnvCache } from '@/lib/env'
import { getKv, resetKvForTests } from '@/lib/kv'
import { getLead, keys, saveLead } from '@/lib/repos'
import type { Lead } from '@/lib/schemas'

function lead(): Lead {
  return {
    id: 'lead_1',
    workspaceId: 'ws_1',
    listenerId: 'lsn_1',
    name: 'Ada',
    role: '',
    company: '',
    bio: '',
    source: 'whatsapp',
    listenerName: 'Lagos ops',
    channel: 'whatsapp',
    phone: '2348012345678',
    handle: '2348012345678',
    inboxStatus: 'needs-reply',
    threadLabel: 'Needs reply',
    flaggedAsHot: false,
    preview: '',
    timestamp: '2026-10-06T10:00:00.000Z',
    unread: false,
    starred: false,
    intentScore: 40,
    dealEstimate: '',
    signalQuote: '',
    signalContext: '',
    reasons: [],
    currentDraft: '',
    leadApproval: 'approved',
    messages: [],
    notes: [],
  }
}

describe('system DM tracking', () => {
  beforeEach(() => {
    process.env.APP_MODE = 'demo'
    resetEnvCache()
    resetKvForTests()
  })

  afterEach(() => {
    resetKvForTests()
    resetEnvCache()
  })

  it('stores agent outbound and indexes the handle for inbound gates', async () => {
    await saveLead(lead())
    const next = await recordSystemDirectSend({
      channel: 'whatsapp',
      leadId: 'lead_1',
      externalId: 'sys.1',
      text: 'Outreach from SignalRoom',
    })
    expect(next.messages[0]?.sender).toBe('agent')
    expect(await hasSystemInitiatedDm('whatsapp', '2348012345678')).toBe(true)
    expect(await getKv().get(keys.systemDmInitiated('whatsapp', '2348012345678'))).toBe('lead_1')
    expect(await getKv().get(keys.messageAnchor('whatsapp', 'sys.1'))).toMatchObject({
      kind: 'lead',
      id: 'lead_1',
    })
    expect(wasInitiatedBySystem(next)).toBe(true)
  })

  it('does not treat phone "me" as system-initiated', async () => {
    await saveLead({
      ...lead(),
      messages: [
        {
          id: 'phone.1',
          sender: 'me',
          text: 'From phone',
          time: '2026-10-06T10:00:00.000Z',
        },
      ],
    })
    expect(wasInitiatedBySystem((await getLead('lead_1'))!)).toBe(false)
    expect(await resolveSystemInitiatedLead('whatsapp', '2348012345678')).toBeNull()
  })

  it('indexes LID aliases so later LID-only webhooks resolve', async () => {
    await saveLead(lead())
    await recordSystemDirectSend({
      channel: 'whatsapp',
      leadId: 'lead_1',
      externalId: 'sys.2',
      text: 'Outreach',
      aliases: ['84212128432185@lid'],
    })
    expect(await resolveSystemInitiatedLead('whatsapp', '84212128432185')).toMatchObject({
      id: 'lead_1',
    })
  })

  it('persists video media so inbox can render a player', async () => {
    await saveLead(lead())
    const next = await recordSystemDirectSend({
      channel: 'whatsapp',
      leadId: 'lead_1',
      externalId: 'sys.video',
      text: 'Short look at how Kilo cuts the chaos',
      mediaKind: 'video',
      mediaUrl: 'https://blob.example/pitch.mp4',
      mediaFileName: 'kilo-goosebumps.mp4',
      mediaByteSize: 12_000_000,
    })
    expect(next.messages[0]).toMatchObject({
      mediaKind: 'video',
      mediaUrl: 'https://blob.example/pitch.mp4',
      mediaFileName: 'kilo-goosebumps.mp4',
    })
    expect(next.preview).toMatch(/^Video:/)
  })
})

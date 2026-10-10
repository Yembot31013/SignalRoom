import { describe, expect, it } from 'vitest'
import { buildListenerKickoffMessage, isKickoffUserMessage } from '@/lib/agent/kickoff'
import type { Listener } from '@/lib/schemas'

describe('listener kickoff', () => {
  it('seeds a user message (operator brief), not an agent reply', () => {
    const listener = {
      id: 'lsn_1',
      workspaceId: 'ws_1',
      slug: 'fleet',
      name: 'Fleet listen',
      channel: 'whatsapp',
      status: 'active',
      groupName: 'Lagos Ops',
      purposePrompt: 'fleet operators',
      avoidAdmins: true,
      activeStreamId: null,
      createdAt: '2026-10-06T10:00:00.000Z',
      updatedAt: '2026-10-06T10:00:00.000Z',
    } satisfies Listener
    const message = buildListenerKickoffMessage({ listener })
    expect(message.role).toBe('user')
    expect(isKickoffUserMessage(message)).toBe(true)
    const text = message.parts[0]?.text ?? ''
    expect(text).toContain('Lagos Ops')
    expect(text).toContain('fleet operators')
    expect(text).toMatch(/listListenerPulse/i)
    expect(text).toMatch(/export/i)
    expect(text).toMatch(/never post/i)
    expect(text).toMatch(/before stating|CALL listListenerPulse/i)
  })

  it('Telegram kickoff uses plain-language archive guidance and never leaks internals', () => {
    const listener = {
      id: 'lsn_tg',
      workspaceId: 'ws_1',
      slug: 'tg-fleet',
      name: 'TG Fleet',
      channel: 'telegram',
      status: 'active',
      groupName: 'Lagos TG Ops',
      purposePrompt: 'fleet operators',
      avoidAdmins: true,
      activeStreamId: null,
      createdAt: '2026-10-06T10:00:00.000Z',
      updatedAt: '2026-10-06T10:00:00.000Z',
    } satisfies Listener
    const message = buildListenerKickoffMessage({ listener })
    const text = message.parts[0]?.text ?? ''
    expect(text).toContain('Lagos TG Ops')
    // Telegram empty-archive path: plain-language "coming in" — not export instructions
    expect(text).toMatch(/coming in/i)
    expect(text).not.toMatch(/export.*\.txt|paperclip/i)
    // Must never leak internal terms to the operator
    expect(text).not.toMatch(/\bcron\b/i)
    expect(text).not.toMatch(/\bqueue\b/i)
    expect(text).not.toMatch(/\block\b/i)
  })

  it('keeps long purpose/offer out of an ICP dump', () => {
    const listener = {
      id: 'lsn_2',
      workspaceId: 'ws_1',
      slug: 'gofer',
      name: 'Gofernets Lagos',
      channel: 'whatsapp',
      status: 'active',
      groupName: 'Gofernets Lagos',
      purposePrompt: 'x'.repeat(400),
      avoidAdmins: true,
      activeStreamId: null,
      createdAt: '2026-10-06T10:00:00.000Z',
      updatedAt: '2026-10-06T10:00:00.000Z',
    } satisfies Listener
    const message = buildListenerKickoffMessage({
      listener,
      targeting: {
        id: 'tgt_1',
        workspaceId: 'ws_1',
        name: 'Custom',
        isDefault: false,
        offer: 'y'.repeat(300),
        customerProblem: 'z'.repeat(300),
        geography: { selected: [], description: '', suggestions: [] },
        companySize: { selected: [], description: '', suggestions: [] },
        decisionMakers: { selected: [], description: '', suggestions: [] },
        painTriggers: { selected: [], description: '', suggestions: [] },
        negativeExclusions: { selected: [], description: '', suggestions: [] },
      },
    })
    const text = message.parts[0]?.text ?? ''
    expect(text.length).toBeLessThan(1400)
    expect(text).toContain('…')
  })
})

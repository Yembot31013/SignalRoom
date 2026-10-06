import { describe, expect, it } from 'vitest'
import { buildListenerKickoffMessage } from '@/lib/agent/kickoff'
import type { Listener } from '@/lib/schemas'

describe('listener kickoff', () => {
  it('seeds an assistant message with purpose and approval rules', () => {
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
    expect(message.role).toBe('assistant')
    const text = message.parts[0]?.text ?? ''
    expect(text).toContain('Lagos Ops')
    expect(text).toContain('fleet operators')
    expect(text).toMatch(/approve/i)
    expect(text).toMatch(/never post/i)
  })
})

import { describe, expect, it } from 'vitest'
import { canAdvanceWizard, stepAfterChannel } from '@/lib/listeners/wizard-nav'

describe('wizard navigation', () => {
  it('skips connect when the channel is already live', () => {
    expect(stepAfterChannel('connected')).toBe('group')
    expect(stepAfterChannel('disconnected')).toBe('connect')
    expect(stepAfterChannel('pending')).toBe('connect')
  })

  it('requires a channel, group, and purpose before advancing those steps', () => {
    expect(canAdvanceWizard('channel', {})).toBe(false)
    expect(canAdvanceWizard('channel', { channel: 'telegram' })).toBe(true)
    expect(canAdvanceWizard('group', { channel: 'telegram' })).toBe(false)
    expect(canAdvanceWizard('group', { channel: 'telegram', groupId: 'g1' })).toBe(true)
    expect(
      canAdvanceWizard('targeting', {
        channel: 'telegram',
        groupId: 'g1',
        purposePrompt: '',
      }),
    ).toBe(false)
    expect(
      canAdvanceWizard('targeting', {
        channel: 'telegram',
        groupId: 'g1',
        purposePrompt: 'fleet operators',
      }),
    ).toBe(true)
  })
})

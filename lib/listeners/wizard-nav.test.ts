import { describe, expect, it } from 'vitest'
import { canAdvanceWizard, stepAfterChannel } from '@/lib/listeners/wizard-nav'

describe('wizard navigation', () => {
  it('skips connect when the channel is already live', () => {
    expect(stepAfterChannel('connected')).toBe('group')
    expect(stepAfterChannel('disconnected')).toBe('connect')
  })

  it('requires a channel and group before advancing those steps', () => {
    expect(canAdvanceWizard('channel', { firstMessage: '' })).toBe(false)
    expect(canAdvanceWizard('channel', { channel: 'telegram', firstMessage: '' })).toBe(true)
    expect(canAdvanceWizard('group', { channel: 'telegram', firstMessage: '' })).toBe(false)
    expect(canAdvanceWizard('group', { channel: 'telegram', groupId: 'g1', firstMessage: '' })).toBe(true)
  })
})

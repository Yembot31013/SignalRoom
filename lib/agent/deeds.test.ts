import { describe, expect, it } from 'vitest'
import { phaseFromState, toolDeedFor } from '@/lib/agent/deeds'

describe('tool deeds', () => {
  it('maps running and done states', () => {
    expect(phaseFromState('input-streaming')).toBe('running')
    expect(phaseFromState('output-available')).toBe('done')
    const deed = toolDeedFor({
      toolName: 'getGroupInfo',
      state: 'input-available',
      input: { reason: 'group used to be fleets' },
    })
    expect(deed.phase).toBe('running')
    expect(deed.label).toMatch(/group/i)
  })
})

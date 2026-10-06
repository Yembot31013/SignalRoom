import { describe, expect, it } from 'vitest'
import { ensureChannelAdapters } from '@/lib/channels'
import { createGetGroupInfoTool } from '@/lib/agent/tools/get-group-info'

describe('getGroupInfo tool', () => {
  it('returns not found when the listener is missing', async () => {
    ensureChannelAdapters()
    const tool = createGetGroupInfoTool({ workspaceId: 'ws_missing', listenerId: 'lsn_missing' })
    const result = await tool.execute({ reason: 'user said this group used to be about fleets' })
    expect(result.found).toBe(false)
    expect(result.note).toMatch(/no group/i)
  })
})

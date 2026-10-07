import { describe, expect, it } from 'vitest'
import { createGetMemberProfileTool } from '@/lib/agent/tools/get-member-profile'

describe('getMemberProfile tool', () => {
  it('returns not found when neither memberId nor handle matches', async () => {
    const tool = createGetMemberProfileTool({ workspaceId: 'ws_missing', listenerId: 'lsn_missing' })
    const result = await tool.execute({ reason: 'who is this person?' })
    expect(result.found).toBe(false)
    expect(result.note).toMatch(/not found/i)
  })
})

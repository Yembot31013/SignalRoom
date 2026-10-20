import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { resetEnvCache } from '@/lib/env'
import { resetKvForTests } from '@/lib/kv'
import {
  createLearningInput,
  listActiveLearningsForPrompt,
  listWorkspaceLearnings,
  saveLearning,
} from '@/lib/repos/learnings-repo'

describe('learnings-repo', () => {
  beforeEach(() => {
    process.env.APP_MODE = 'demo'
    resetEnvCache()
    resetKvForTests()
  })

  afterEach(() => {
    resetKvForTests()
    resetEnvCache()
  })

  it('leaves an empty workspace brain empty (no niche seed)', async () => {
    const rows = await listActiveLearningsForPrompt({ workspaceId: 'ws_1' })
    expect(rows).toEqual([])
    expect(await listWorkspaceLearnings('ws_1')).toEqual([])
  })

  it('archives legacy logistics auto-seeds on read', async () => {
    await saveLearning(
      createLearningInput({
        workspaceId: 'ws_legacy',
        scope: 'workspace',
        kind: 'role',
        title: 'Shipper vs logistics brand',
        rule:
          'Shippers (need-a-rider / bare A→B): skip Mind when ICP is fleet/ops — never invent courier intros.',
        source: 'agent',
      }),
    )
    const active = await listActiveLearningsForPrompt({ workspaceId: 'ws_legacy' })
    expect(active).toEqual([])
    const all = await listWorkspaceLearnings('ws_legacy')
    expect(all[0]?.status).toBe('archived')
  })

  it('puts listener overlays ahead of workspace rules', async () => {
    await saveLearning(
      createLearningInput({
        workspaceId: 'ws_1',
        scope: 'workspace',
        kind: 'outreach',
        title: 'Workspace rule',
        rule: 'Workspace: stay soft on cold opens in every room.',
        source: 'operator',
      }),
    )
    await saveLearning(
      createLearningInput({
        workspaceId: 'ws_1',
        scope: 'listener',
        listenerId: 'lsn_1',
        kind: 'qualification',
        title: 'This group only',
        rule: 'This group is mostly shippers looking for riders.',
        source: 'operator',
      }),
    )
    const rows = await listActiveLearningsForPrompt({
      workspaceId: 'ws_1',
      listenerId: 'lsn_1',
    })
    expect(rows[0]?.scope).toBe('listener')
    expect(rows.some((row) => row.scope === 'workspace')).toBe(true)
  })
})

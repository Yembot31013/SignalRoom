import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { resetEnvCache } from '@/lib/env'
import { resetKvForTests } from '@/lib/kv'
import { emptyProjectDocs } from '@/lib/docs/empty'
import {
  createWorkspace,
  deleteWorkspace,
  listWorkspacesForUser,
  saveWorkspace,
} from '@/lib/repos'
import { getCurrentWorkspace, setCurrentWorkspace } from '@/lib/workspace/current'

const emptyDocs = emptyProjectDocs('https://acme.test')

describe('workspace repository', () => {
  beforeEach(() => {
    process.env.APP_MODE = 'demo'
    resetEnvCache()
    resetKvForTests()
  })

  afterEach(() => {
    resetKvForTests()
    resetEnvCache()
  })

  it('creates and lists a workspace for a user', async () => {
    const created = await createWorkspace({
      ownerUserId: 'user_1',
      name: 'Kilo Business',
      websiteUrl: 'https://business.kiloapp.org',
      defaultModelId: 'gemini-2.5-flash',
      docs: emptyDocs,
    })
    expect(created.id.startsWith('ws_')).toBe(true)
    expect(created.slug).toBe('kilo-business')
    const listed = await listWorkspacesForUser('user_1')
    expect(listed).toHaveLength(1)
    expect(listed[0]?.id).toBe(created.id)
    const current = await getCurrentWorkspace('user_1')
    expect(current?.id).toBe(created.id)
  })

  it('round-trips an update without mutating the original object', async () => {
    const created = await createWorkspace({
      ownerUserId: 'user_1',
      name: 'Acme',
      websiteUrl: 'https://acme.test',
      defaultModelId: 'gemini-2.5-flash',
      docs: emptyDocs,
    })
    const originalName = created.name
    const saved = await saveWorkspace({ ...created, name: 'Acme Fleet' })
    expect(created.name).toBe(originalName)
    expect(saved.name).toBe('Acme Fleet')
  })

  it('switches and deletes workspaces', async () => {
    const first = await createWorkspace({
      ownerUserId: 'user_1',
      name: 'First',
      websiteUrl: 'https://first.test',
      defaultModelId: 'gemini-2.5-flash',
      docs: emptyDocs,
    })
    const second = await createWorkspace({
      ownerUserId: 'user_1',
      name: 'Second',
      websiteUrl: 'https://second.test',
      defaultModelId: 'gemini-2.5-flash',
      docs: emptyDocs,
    })
    expect((await getCurrentWorkspace('user_1'))?.id).toBe(second.id)
    await setCurrentWorkspace('user_1', first.id)
    expect((await getCurrentWorkspace('user_1'))?.id).toBe(first.id)
    await deleteWorkspace('user_1', first.id)
    const remaining = await listWorkspacesForUser('user_1')
    expect(remaining).toHaveLength(1)
    expect(remaining[0]?.id).toBe(second.id)
    expect((await getCurrentWorkspace('user_1'))?.id).toBe(second.id)
  })
})

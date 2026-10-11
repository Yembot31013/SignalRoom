import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { resetEnvCache } from '@/lib/env'
import { resetKvForTests } from '@/lib/kv'
import { emptyProjectDocs } from '@/lib/docs/empty'
import {
  createListener,
  createWorkspace,
  deleteListener,
  getListener,
  getListenerBySlug,
  listActiveListenersByGroup,
  listListeners,
  listMembers,
  renameListener,
  saveMember,
  setListenerStatus,
} from '@/lib/repos'
import { nowIso } from '@/lib/schemas'

describe('listener pause and delete', () => {
  beforeEach(() => {
    process.env.APP_MODE = 'demo'
    resetEnvCache()
    resetKvForTests()
  })

  afterEach(() => {
    resetKvForTests()
    resetEnvCache()
  })

  async function seed() {
    const workspace = await createWorkspace({
      ownerUserId: 'user_1',
      name: 'Fleet Co',
      websiteUrl: 'https://fleet.test',
      defaultModelId: 'gemini-2.5-flash',
      docs: emptyProjectDocs('https://fleet.test'),
    })
    const listener = await createListener({
      workspaceId: workspace.id,
      name: 'Lagos Ops',
      channel: 'whatsapp',
      status: 'active',
      groupId: '120363@g.us',
      groupName: 'Lagos Ops',
      avoidAdmins: true,
    })
    await saveMember({
      id: 'mem_1',
      workspaceId: workspace.id,
      listenerId: listener.id,
      channelUserId: '2348012345678',
      name: 'Ada',
      company: '',
      messagesCount: 1,
      status: 'passive',
      aiMindCategory: 'passive',
      aiMindThought: 'Synced',
      lastSnippet: 'hello',
      reasoning: 'test',
      messages: [],
      lastActiveAt: nowIso(),
    })
    return { workspace, listener }
  }

  it('pauses and resumes without dropping group indexes', async () => {
    const { listener } = await seed()
    const paused = await setListenerStatus(listener.id, 'paused')
    expect(paused.status).toBe('paused')
    expect(await listActiveListenersByGroup('whatsapp', '120363@g.us')).toHaveLength(0)

    const resumed = await setListenerStatus(listener.id, 'active')
    expect(resumed.status).toBe('active')
    expect(await listActiveListenersByGroup('whatsapp', '120363@g.us')).toHaveLength(1)
  })

  it('rejects invalid status values', async () => {
    const { listener } = await seed()
    await expect(setListenerStatus(listener.id, 'draft')).rejects.toThrow(/status/i)
  })

  it('renames display name without changing slug', async () => {
    const { workspace, listener } = await seed()
    const renamed = await renameListener(listener.id, '  Gofernets Jobs  ')
    expect(renamed.name).toBe('Gofernets Jobs')
    expect(renamed.slug).toBe(listener.slug)
    expect(await getListenerBySlug(workspace.id, listener.slug)).toMatchObject({
      id: listener.id,
      name: 'Gofernets Jobs',
    })
  })

  it('rejects too-short rename', async () => {
    const { listener } = await seed()
    await expect(renameListener(listener.id, 'x')).rejects.toThrow(/at least 2/i)
  })

  it('deletes listener roster indexes and members', async () => {
    const { workspace, listener } = await seed()
    await deleteListener(listener.id)

    expect(await getListener(listener.id)).toBeNull()
    expect(await getListenerBySlug(workspace.id, listener.slug)).toBeNull()
    expect(await listListeners(workspace.id)).toHaveLength(0)
    expect(await listMembers(listener.id)).toHaveLength(0)
    expect(await listActiveListenersByGroup('whatsapp', '120363@g.us')).toHaveLength(0)
  })

  it('deletes a large roster without hanging on sequential reads', async () => {
    const { workspace, listener } = await seed()
    await Promise.all(
      Array.from({ length: 120 }, (_, index) =>
        saveMember({
          id: `mem_bulk_${index}`,
          workspaceId: workspace.id,
          listenerId: listener.id,
          channelUserId: `234800000${String(index).padStart(4, '0')}`,
          name: `Member ${index}`,
          company: '',
          messagesCount: 0,
          status: 'passive',
          aiMindCategory: 'passive',
          aiMindThought: '',
          lastSnippet: '',
          reasoning: '',
          messages: [],
          lastActiveAt: nowIso(),
        }),
      ),
    )

    const started = Date.now()
    await deleteListener(listener.id)
    expect(Date.now() - started).toBeLessThan(5_000)
    expect(await getListener(listener.id)).toBeNull()
    expect(await listMembers(listener.id)).toHaveLength(0)
  })
})

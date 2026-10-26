import { describe, expect, it } from 'vitest'
import {
  STALE_SENDING_MS,
  WORKFLOW_ORPHAN_GRACE_MS,
  isCronDeliverable,
  isDueForDelivery,
  shouldTrackInDueIndex,
} from '@/lib/schedule/due-send-policy'
import type { ScheduledSend } from '@/lib/schemas'

function send(partial: Partial<ScheduledSend> & Pick<ScheduledSend, 'status'>): ScheduledSend {
  return {
    id: 'snd_1',
    workspaceId: 'ws_1',
    listenerId: 'lsn_1',
    leadId: 'lead_1',
    channel: 'whatsapp',
    kind: 'direct',
    purpose: 'first-dm',
    to: '234801',
    body: 'Hi',
    notBefore: '2026-10-11T08:00:00.000Z',
    createdAt: '2026-10-10T12:00:00.000Z',
    ...partial,
  }
}

describe('due-send-policy', () => {
  const now = Date.parse('2026-10-11T09:00:00.000Z')

  it('tracks queued/deferred/sending in the due index, not terminal states', () => {
    expect(shouldTrackInDueIndex('queued')).toBe(true)
    expect(shouldTrackInDueIndex('sending')).toBe(true)
    expect(shouldTrackInDueIndex('sent')).toBe(false)
    expect(shouldTrackInDueIndex('failed')).toBe(false)
  })

  it('does not deliver a send the operator is editing', () => {
    expect(
      isDueForDelivery(
        send({ status: 'queued', notBefore: '2026-10-11T08:00:00.000Z', held: true }),
        now,
      ),
    ).toBe(false)
  })

  it('marks queued rows due only after notBefore', () => {
    expect(
      isDueForDelivery(send({ status: 'queued', notBefore: '2026-10-11T10:00:00.000Z' }), now),
    ).toBe(false)
    expect(
      isDueForDelivery(send({ status: 'queued', notBefore: '2026-10-11T08:00:00.000Z' }), now),
    ).toBe(true)
  })

  it('rescues stale sending rows', () => {
    const fresh = send({
      status: 'sending',
      updatedAt: new Date(now - 60_000).toISOString(),
    })
    const stale = send({
      status: 'sending',
      updatedAt: new Date(now - STALE_SENDING_MS - 1).toISOString(),
    })
    expect(isDueForDelivery(fresh, now)).toBe(false)
    expect(isDueForDelivery(stale, now)).toBe(true)
    expect(isCronDeliverable(stale, now)).toBe(true)
  })

  it('lets cron deliver orphans immediately when due', () => {
    const orphan = send({ status: 'queued', workflowRunId: undefined })
    expect(isCronDeliverable(orphan, now)).toBe(true)
  })

  it('skips fresh workflow-owned rows, then orphans them after grace', () => {
    const owned = send({
      status: 'queued',
      workflowRunId: 'wrun_1',
      notBefore: new Date(now - 60_000).toISOString(),
    })
    expect(isCronDeliverable(owned, now)).toBe(false)

    const staleOwned = send({
      status: 'queued',
      workflowRunId: 'wrun_1',
      notBefore: new Date(now - WORKFLOW_ORPHAN_GRACE_MS - 1).toISOString(),
    })
    expect(isCronDeliverable(staleOwned, now)).toBe(true)
  })
})

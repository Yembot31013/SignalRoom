import { after } from 'next/server'
import { requireUserId } from '@/lib/auth/session'
import { AppError, errorResponse, ok } from '@/lib/errors'
import { ensureListenerPurposeTargeting } from '@/lib/listeners/ensure-purpose-targeting'
import { hydrateTargetingScopes } from '@/lib/listeners/hydrate-targeting'
import { mergeTargetingWithProject } from '@/lib/listeners/merge-targeting'
import { syncListenerChannelRoster } from '@/lib/listeners/sync-channel-roster'
import { resolveTelegramSyncStatus } from '@/lib/listeners/telegram-sync-status'
import { getListenerBySlug, listMembers, listTargetingScopes } from '@/lib/repos'
import { requireCurrentWorkspace } from '@/lib/workspace/current'

type Params = { params: Promise<{ slug: string }> }

/**
 * Light listener shell — no member roster.
 * Members load via GET /api/listeners/[id]/members so chat can mount independently.
 */
export async function GET(_request: Request, { params }: Params): Promise<Response> {
  try {
    const userId = await requireUserId()
    const { slug } = await params
    const workspace = await requireCurrentWorkspace(userId)
    let listener = await getListenerBySlug(workspace.id, slug)
    if (!listener) {
      throw new AppError('not_found', 'Listener not found')
    }

    // Repair: purpose essay → custom Targeting Brief overlay (idempotent).
    const purposeFix = await ensureListenerPurposeTargeting(listener)
    if (purposeFix.updated) {
      listener = (await getListenerBySlug(workspace.id, slug)) ?? listener
    }

    const stored = await listTargetingScopes(workspace.id)
    const targeting = hydrateTargetingScopes(workspace.id, workspace.docs, stored)
    const project = targeting.find((item) => item.isDefault) ?? null
    const listenerScope =
      (listener.targetingScopeId
        ? targeting.find((item) => item.id === listener.targetingScopeId)
        : null) ??
      targeting.find((item) => item.listenerId === listener.id) ??
      null
    const scope = mergeTargetingWithProject(
      purposeFix.scope ?? listenerScope,
      project,
    )

    // Light background sync only — members API also schedules; lock prevents double work.
    if (listener.channel === 'telegram') {
      const roster = await listMembers(listener.id)
      const sync = await resolveTelegramSyncStatus(listener.id)
      if (roster.length === 0 && sync?.state !== 'running') {
        after(() => {
          void syncListenerChannelRoster(listener, {
            participantLimit: 80,
          })
        })
      }
    }

    return ok({
      workspace: { id: workspace.id, name: workspace.name },
      listener,
      targeting: scope,
      projectTargeting: project,
    })
  } catch (error) {
    return errorResponse(error)
  }
}

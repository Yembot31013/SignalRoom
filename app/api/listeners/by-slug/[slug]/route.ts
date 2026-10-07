import { after } from 'next/server'
import { requireUserId } from '@/lib/auth/session'
import { enrichListenerMemberProfiles } from '@/lib/channels/contact-profile'
import { AppError, errorResponse, ok } from '@/lib/errors'
import { hydrateTargetingScopes } from '@/lib/listeners/hydrate-targeting'
import { mergeTargetingWithProject } from '@/lib/listeners/merge-targeting'
import { getListenerBySlug, listMembers, listTargetingScopes } from '@/lib/repos'
import { requireCurrentWorkspace } from '@/lib/workspace/current'

type Params = { params: Promise<{ slug: string }> }

export async function GET(_request: Request, { params }: Params): Promise<Response> {
  try {
    const userId = await requireUserId()
    const { slug } = await params
    const workspace = await requireCurrentWorkspace(userId)
    const listener = await getListenerBySlug(workspace.id, slug)
    if (!listener) {
      throw new AppError('not_found', 'Listener not found')
    }
    const [members, stored] = await Promise.all([
      listMembers(listener.id),
      listTargetingScopes(workspace.id),
    ])
    const targeting = hydrateTargetingScopes(workspace.id, workspace.docs, stored)
    const project = targeting.find((item) => item.isDefault) ?? null
    const listenerScope =
      (listener.targetingScopeId
        ? targeting.find((item) => item.id === listener.targetingScopeId)
        : null) ??
      targeting.find((item) => item.listenerId === listener.id) ??
      null
    const scope = mergeTargetingWithProject(listenerScope, project)

    after(() => {
      void enrichListenerMemberProfiles(listener.id, members)
    })

    return ok({ workspace, listener, members, targeting: scope, projectTargeting: project })
  } catch (error) {
    return errorResponse(error)
  }
}

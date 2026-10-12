import { after } from 'next/server'
import { z } from 'zod'
import { requireUserId } from '@/lib/auth/session'
import {
  enrichLeadsMissingAvatars,
  enrichListenersMissingGroupAvatars,
} from '@/lib/channels/contact-profile'
import { AppError, errorResponse, ok } from '@/lib/errors'
import { countInboxAttention, countQueuedOutbound } from '@/lib/inbox/nav-counts'
import {
  deleteWorkspace,
  listLeads,
  listListeners,
  listTargetingScopes,
  listWorkspacesForUser,
} from '@/lib/repos'
import { listWorkspaceSends } from '@/lib/repos/send-repo'
import { getCurrentWorkspace, setCurrentWorkspace } from '@/lib/workspace/current'

const switchSchema = z.object({
  workspaceId: z.string().min(1),
})

const deleteSchema = z.object({
  workspaceId: z.string().min(1),
})

export async function GET(): Promise<Response> {
  try {
    const userId = await requireUserId()
    const workspaces = await listWorkspacesForUser(userId)
    const workspace = await getCurrentWorkspace(userId)
    if (!workspace) {
      return ok({
        workspace: null,
        workspaces,
        listeners: [],
        leads: [],
        targeting: [],
        nav: { inboxUnread: 0, queuedOutbound: 0 },
      })
    }
    const [listeners, leads, targeting, sends] = await Promise.all([
      listListeners(workspace.id),
      listLeads(workspace.id),
      listTargetingScopes(workspace.id),
      listWorkspaceSends(workspace.id),
    ])
    after(() => {
      void enrichLeadsMissingAvatars(leads)
      void enrichListenersMissingGroupAvatars(listeners)
    })
    return ok({
      workspace,
      workspaces,
      listeners,
      leads,
      targeting,
      nav: {
        inboxUnread: countInboxAttention(leads),
        queuedOutbound: countQueuedOutbound(sends),
      },
    })
  } catch (error) {
    return errorResponse(error)
  }
}

export async function PATCH(request: Request): Promise<Response> {
  try {
    const userId = await requireUserId()
    const body: unknown = await request.json()
    const parsed = switchSchema.safeParse(body)
    if (!parsed.success) {
      throw new AppError('validation', 'workspaceId is required')
    }
    const workspace = await setCurrentWorkspace(userId, parsed.data.workspaceId)
    const listeners = await listListeners(workspace.id)
    return ok({ workspace, listeners })
  } catch (error) {
    return errorResponse(error)
  }
}

export async function DELETE(request: Request): Promise<Response> {
  try {
    const userId = await requireUserId()
    const body: unknown = await request.json().catch(() => null)
    const parsed = deleteSchema.safeParse(body)
    if (!parsed.success) {
      throw new AppError('validation', 'workspaceId is required')
    }
    await deleteWorkspace(userId, parsed.data.workspaceId)
    const workspaces = await listWorkspacesForUser(userId)
    const workspace = await getCurrentWorkspace(userId)
    return ok({ workspace, workspaces })
  } catch (error) {
    return errorResponse(error)
  }
}

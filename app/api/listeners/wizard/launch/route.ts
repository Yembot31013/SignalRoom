import { after } from 'next/server'
import { requireUserId } from '@/lib/auth/session'
import { buildListenerKickoffMessage } from '@/lib/agent/kickoff'
import { ensureListenerKickoffReply } from '@/lib/agent/run-kickoff'
import { ensureChannelAdapters, getChannelAdapter } from '@/lib/channels'
import {
  PROFILE_PAGE_SIZE,
  enrichListenerMemberProfiles,
  enrichListenersMissingGroupAvatars,
} from '@/lib/channels/contact-profile'
import { errorResponse, ok } from '@/lib/errors'
import { createId } from '@/lib/ids'
import { jidToHandle } from '@/lib/channels/wassender-parse'
import { wizardDraftInputSchema } from '@/lib/listeners/wizard'
import {
  applySpecializationToScope,
  specializeListenerTargeting,
} from '@/lib/listeners/specialize-targeting'
import { syncListenerChannelRoster } from '@/lib/listeners/sync-channel-roster'
import {
  clearWizardDraft,
  createListener,
  getDefaultTargetingScope,
  getTargetingScope,
  getWizardDraft,
  getWorkspace,
  listMembers,
  saveConversation,
  saveMember,
  saveTargetingScope,
} from '@/lib/repos'
import { nowIso } from '@/lib/schemas'
import { requireCurrentWorkspace } from '@/lib/workspace/current'

export async function POST(): Promise<Response> {
  try {
    const userId = await requireUserId()
    const workspace = await requireCurrentWorkspace(userId)
    const draft = await getWizardDraft(userId)
    if (!draft) {
      return Response.json(
        { success: false, data: null, error: 'No wizard draft to launch.', code: 'validation' },
        { status: 400 },
      )
    }
    const parsed = wizardDraftInputSchema.safeParse({
      step: 'review',
      channel: draft.channel,
      connectionId: draft.connectionId,
      groupId: draft.groupId,
      groupName: draft.groupName,
      groupAvatarUrl: draft.groupAvatarUrl,
      targetingScopeId: draft.targetingScopeId,
      inheritProjectTargeting: draft.inheritProjectTargeting ?? true,
      purposePrompt: draft.purposePrompt ?? '',
      avoidAdmins: draft.avoidAdmins ?? true,
      name: draft.name || draft.groupName || 'Listener',
    })
    if (!parsed.success || !parsed.data.channel || !parsed.data.groupId) {
      const first = parsed.success ? undefined : parsed.error.issues[0]
      return Response.json(
        {
          success: false,
          data: null,
          error: first?.message ?? 'Finish channel, group, and purpose first.',
          code: 'validation',
        },
        { status: 400 },
      )
    }

    const project = await getDefaultTargetingScope(workspace.id)
    const workspaceDocs = (await getWorkspace(workspace.id))?.docs ?? workspace.docs
    let targetingScopeId = parsed.data.targetingScopeId
    if (project && parsed.data.purposePrompt.trim()) {
      // Always (re)build custom overlay from the purpose essay so Targeting Brief
      // shows Custom chips, not a silent copy of project defaults.
      const specialized = await specializeListenerTargeting({
        docs: workspaceDocs,
        projectScope: project,
        purpose: parsed.data.purposePrompt,
        groupName: parsed.data.groupName,
      })
      const scope = await saveTargetingScope(
        applySpecializationToScope(project, specialized, {
          id: targetingScopeId || createId('tgt'),
          workspaceId: workspace.id,
          purpose: parsed.data.purposePrompt,
          avoidAdmins: parsed.data.avoidAdmins,
        }),
      )
      targetingScopeId = scope.id
    } else if (targetingScopeId) {
      const existingScope = await getTargetingScope(targetingScopeId)
      if (existingScope) {
        await saveTargetingScope({
          ...existingScope,
          avoidAdmins: parsed.data.avoidAdmins,
          purpose: parsed.data.purposePrompt || existingScope.purpose,
        })
      }
    }

    const listener = await createListener({
      workspaceId: workspace.id,
      name: parsed.data.name,
      channel: parsed.data.channel,
      status: 'active',
      groupId: parsed.data.groupId,
      groupName: parsed.data.groupName,
      ...(parsed.data.groupAvatarUrl
        ? {
            groupAvatarUrl: parsed.data.groupAvatarUrl,
            groupAvatarSyncedAt: nowIso(),
          }
        : {}),
      connectionId: parsed.data.connectionId,
      targetingScopeId,
      purposePrompt: parsed.data.purposePrompt || undefined,
      avoidAdmins: parsed.data.avoidAdmins,
    })

    if (targetingScopeId) {
      const scope = await getTargetingScope(targetingScopeId)
      if (scope) {
        await saveTargetingScope({ ...scope, listenerId: listener.id })
      }
    }

    ensureChannelAdapters()
    const adapter = getChannelAdapter(parsed.data.channel)
    const participants = await adapter
      .getParticipants(workspace.id, parsed.data.groupId)
      .catch(() => [])
    const existing = await listMembers(listener.id)
    const byHandle = new Map(existing.map((member) => [member.channelUserId, member]))
    for (const participant of participants) {
      const handle = jidToHandle(participant.handle ?? participant.id)
      const prior = byHandle.get(handle)
      const isAdmin = Boolean(participant.isAdmin)
      const blocked = parsed.data.avoidAdmins && isAdmin
      if (prior) {
        await saveMember({
          ...prior,
          isAdmin,
          ...(blocked
            ? {
                status: 'excluded' as const,
                aiMindCategory: 'excluded' as const,
                aiMindThought: '',
                reasoning: 'Skipped for outreach because avoidAdmins is enabled.',
                inMind: false,
              }
            : {}),
        })
        continue
      }
      const rawName = (participant.name || '').trim()
      const displayName =
        !rawName || rawName.includes('@') || rawName === participant.id ? handle : rawName
      await saveMember({
        id: createId('mem'),
        workspaceId: workspace.id,
        listenerId: listener.id,
        channelUserId: handle,
        name: displayName,
        company: '',
        isAdmin,
        messagesCount: 0,
        lastActiveAt: nowIso(),
        status: blocked ? 'excluded' : 'passive',
        aiMindCategory: blocked ? 'excluded' : 'passive',
        aiMindThought: '',
        inMind: false,
        lastSnippet: '',
        reasoning: blocked
          ? 'Skipped for outreach because avoidAdmins is enabled.'
          : 'Roster sync — waiting for messages.',
        messages: [],
      })
    }

    const scopeForKickoff = targetingScopeId ? await getTargetingScope(targetingScopeId) : null
    const kickoff = buildListenerKickoffMessage({
      listener,
      targeting: scopeForKickoff,
    })
    await saveConversation({
      id: `conv_${listener.id}`,
      workspaceId: workspace.id,
      listenerId: listener.id,
      activeStreamId: null,
      messages: [kickoff],
      updatedAt: nowIso(),
    })

    await clearWizardDraft(userId)

    after(async () => {
      if (listener.channel === 'telegram') {
        await syncListenerChannelRoster(listener, {
          participantLimit: 80,
        }).catch(() => undefined)
      }
      await enrichListenersMissingGroupAvatars([listener]).catch(() => undefined)
      const roster = await listMembers(listener.id)
      await enrichListenerMemberProfiles(listener.id, roster, {
        limit: PROFILE_PAGE_SIZE,
        memberIds: roster
          .slice()
          .sort((a, b) => (b.messagesCount ?? 0) - (a.messagesCount ?? 0))
          .slice(0, PROFILE_PAGE_SIZE)
          .map((member) => member.id),
      })
      // Give the open listen page ~12s to own the live SSE stream; only run
      // background kickoff if the user never opened chat (or stream failed).
      await new Promise((resolve) => setTimeout(resolve, 12_000))
      await ensureListenerKickoffReply(listener.id)
    })

    return ok(listener)
  } catch (error) {
    return errorResponse(error)
  }
}

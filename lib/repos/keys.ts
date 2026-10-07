import type { Channel } from '@/lib/schemas'

export const keys = {
  userWorkspaces: (userId: string) => `user:${userId}:workspaces`,
  allWorkspaces: () => 'workspaces:all',
  userCurrentWorkspace: (userId: string) => `user:${userId}:current-workspace`,
  workspace: (workspaceId: string) => `workspace:${workspaceId}`,
  workspaceBySlug: (slug: string) => `workspace:slug:${slug}`,
  workspaceListeners: (workspaceId: string) => `workspace:${workspaceId}:listeners`,
  workspaceLeads: (workspaceId: string) => `workspace:${workspaceId}:leads`,
  workspaceDocs: (workspaceId: string) => `workspace:${workspaceId}:docs`,
  workspaceTargeting: (workspaceId: string) => `workspace:${workspaceId}:targeting`,
  workspaceConnections: (workspaceId: string) => `workspace:${workspaceId}:connections`,
  workspaceSends: (workspaceId: string) => `workspace:${workspaceId}:sends`,
  workspaceSchedule: (workspaceId: string) => `workspace:${workspaceId}:schedule`,
  listener: (listenerId: string) => `listener:${listenerId}`,
  listenerBySlug: (workspaceId: string, slug: string) =>
    `workspace:${workspaceId}:listener-slug:${slug}`,
  listenerMembers: (listenerId: string) => `listener:${listenerId}:members`,
  memberByHandle: (listenerId: string, handle: string) =>
    `listener:${listenerId}:member-handle:${handle}`,
  listenerConversation: (listenerId: string) => `listener:${listenerId}:conversation`,
  listenerArtifacts: (listenerId: string) => `listener:${listenerId}:artifacts`,
  artifact: (artifactId: string) => `artifact:${artifactId}`,
  listenerWizard: (userId: string) => `user:${userId}:listener-wizard`,
  lead: (leadId: string) => `lead:${leadId}`,
  member: (memberId: string) => `member:${memberId}`,
  connection: (connectionId: string) => `connection:${connectionId}`,
  connectionByChannel: (workspaceId: string, channel: Channel) =>
    `workspace:${workspaceId}:connection:${channel}`,
  targeting: (scopeId: string) => `targeting:${scopeId}`,
  send: (sendId: string) => `send:${sendId}`,
  sendDue: () => 'queue:sends:due',
  webhookDedupe: (channel: Channel, messageId: string) =>
    `webhook:${channel}:msg:${messageId}`,
  messageAnchor: (channel: Channel, messageId: string) =>
    `msg-anchor:${channel}:${messageId}`,
  leadByHandle: (channel: Channel, handle: string) => `lead-handle:${channel}:${handle}`,
  /** Set only when SignalRoom (not the phone) sent a 1:1. Gates inbound DMs. */
  systemDmInitiated: (channel: Channel, handle: string) => `system-dm:${channel}:${handle}`,
  wassenderWebhookSecrets: () => 'wassender:webhook-secrets',
  listenerByGroup: (channel: Channel, groupId: string) => `listener-group:${channel}:${groupId}`,
  listenersByGroup: (channel: Channel, groupId: string) =>
    `listener-group-set:${channel}:${groupId}`,
  rateWindow: (scope: string, bucket: string) => `ratelimit:${scope}:${bucket}`,
  crawlJob: (jobId: string) => `crawl:${jobId}`,
} as const

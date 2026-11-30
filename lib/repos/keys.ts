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
  workspaceLearnings: (workspaceId: string) => `workspace:${workspaceId}:learnings`,
  listenerLearnings: (listenerId: string) => `listener:${listenerId}:learnings`,
  /** Embedding cerebrum for workspace learnings (RAG recall). */
  workspaceLearningVectors: (workspaceId: string) =>
    `workspace:${workspaceId}:learning-vectors`,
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
  /** NX lock while Telegram roster/history sync is running. */
  listenerTelegramSyncLock: (listenerId: string) => `listener:${listenerId}:tg-sync-lock`,
  /** Last Telegram sync status for UI / agent (idle|running|ok|throttled|error). */
  listenerTelegramSyncStatus: (listenerId: string) => `listener:${listenerId}:tg-sync-status`,
  /** JSONL message archive index (blob chunks + backfill cursor). */
  listenerMessageArchive: (listenerId: string) => `listener:${listenerId}:msg-archive`,
  archiveChunkBody: (pathname: string) => `archive-chunk:${pathname}`,
  listenerArchiveSenders: (listenerId: string) => `listener:${listenerId}:archive-senders`,
  listenerArchiveRecentIds: (listenerId: string) => `listener:${listenerId}:archive-recent-ids`,
  /** Set of listener ids with unfinished Telegram archive backfill (cron drains). */
  telegramArchiveBackfillQueue: () => 'queue:telegram:archive-backfill',
  /** Incoming archive message count for a calendar day (YYYY-MM-DD). */
  listenerArchiveDayMessages: (listenerId: string, day: string) =>
    `listener:${listenerId}:archive-day:${day}:messages`,
  /** Unique senders who posted on a calendar day. */
  listenerArchiveDaySenders: (listenerId: string, day: string) =>
    `listener:${listenerId}:archive-day:${day}:senders`,
  /** Background Mind hunt job for a listener (one active at a time). */
  listenerHuntJob: (listenerId: string) => `listener:${listenerId}:hunt-job`,
  /** Set of listener ids with queued/running background hunts (cron drains). */
  huntJobQueue: () => 'queue:hunt:jobs',
  /**
   * Telegram listeners that need Mind pipeline work (auto-hunt safety + needsMindReview drain).
   * Enqueued after productive sync/catch-up; drained by hunt cron.
   */
  telegramMindPipelineQueue: () => 'queue:telegram:mind-pipeline',
  /** Cooldown marker so auto-hunt does not restart every sync tick. */
  listenerTelegramAutoHuntAt: (listenerId: string) =>
    `listener:${listenerId}:tg-auto-hunt-at`,
  /** Member ids awaiting catch-up live-eval after Telegram forward sync. */
  listenerTelegramPendingLiveEval: (listenerId: string) =>
    `listener:${listenerId}:tg-pending-live-eval`,
  /**
   * WhatsApp listeners that need Mind pipeline work (auto archive hunt +
   * needsMindReview drain). Enqueued from members GET / inbound; drained by hunt cron.
   */
  whatsappMindPipelineQueue: () => 'queue:whatsapp:mind-pipeline',
  /** Cooldown marker so WA auto-hunt does not restart every tick. */
  listenerWhatsAppAutoHuntAt: (listenerId: string) =>
    `listener:${listenerId}:wa-auto-hunt-at`,
} as const

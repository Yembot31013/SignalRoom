import type { Channel, ChannelGroup, ConnectionStatus } from '@/lib/schemas'

export type ConnectStartInput = {
  workspaceId: string
  phone?: string
}

export type ConnectContinueInput = {
  connectionId: string
  code?: string
  password?: string
}

export type DeliveryStatus = 'sent' | 'delivered' | 'read' | 'failed'

export type ParsedInboundMessage = {
  externalId: string
  groupId: string
  senderId: string
  senderName: string
  text: string
  sentAt: string
  isDirect: boolean
  /** Extra handles (e.g. WhatsApp LID) to index alongside the primary phone senderId. */
  senderAliases?: string[]
  /** Swipe-to-reply / quote on WhatsApp (Baileys contextInfo). */
  replyToId?: string
  replyToText?: string
}

export type ParsedWebhookEvent =
  | { kind: 'inbound'; message: ParsedInboundMessage }
  | {
      kind: 'sent'
      externalId: string
      to: string
      sentAt: string
      alternateIds?: string[]
      /** Body when present — used to mirror phone-sent DMs into system-initiated threads. */
      text?: string
      replyToId?: string
      replyToText?: string
    }
  | { kind: 'deleted'; externalId: string; alternateIds?: string[] }
  | { kind: 'receipt'; externalId: string; status: DeliveryStatus; alternateIds?: string[] }

export type ChannelGroupInfo = {
  id: string
  name: string
  description: string
  owner?: string
  memberCount?: number
  createdAt?: string
}

export interface ChannelAdapter {
  readonly channel: Channel
  getConnectionStatus(workspaceId: string): Promise<ConnectionStatus>
  startConnect(input: ConnectStartInput): Promise<{
    connectionId: string
    status: ConnectionStatus
    qrPayload?: string
    hint: string
    /** Telegram: wait for in-app / SMS code next. */
    needsCode?: boolean
  }>
  continueConnect(input: ConnectContinueInput): Promise<{
    status: ConnectionStatus
    hint: string
    needsCode?: boolean
    needsPassword?: boolean
  }>
  listGroups(workspaceId: string): Promise<ChannelGroup[]>
  getGroupInfo(workspaceId: string, groupId: string): Promise<ChannelGroupInfo>
  getParticipants(workspaceId: string, groupId: string): Promise<
    Array<{ id: string; name: string; handle?: string; isAdmin?: boolean }>
  >
  /** Hard-blocked — SignalRoom never posts in the group. */
  sendGroupMessage(input: {
    workspaceId: string
    groupId: string
    text: string
  }): Promise<{ externalId: string }>
  sendDirectMessage(input: {
    workspaceId: string
    to: string
    text: string
    /** Telegram: listener group id — helps resolve group-only peers. */
    groupId?: string
    /** Telegram: @username when known. */
    username?: string
    /** Telegram: cached access_hash from peer prepare / Mind capture. */
    accessHash?: string
    /** Telegram: message ids they sent in the listener group (cold DM resolve). */
    groupMessageIds?: number[]
    /** Optional media (WhatsApp video/image) so phone + inbox stay aligned. */
    mediaKind?: 'video' | 'image' | 'audio' | 'document'
    mediaUrl?: string
  }): Promise<{ externalId: string; alternateIds?: string[]; deferredUntil?: string }>
  verifyWebhook(headers: Headers, rawBody: string): Promise<boolean>
  parseWebhook(payload: unknown): Promise<ParsedWebhookEvent | null>
}

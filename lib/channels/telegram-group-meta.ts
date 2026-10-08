import { Api, type TelegramClient } from 'teleproto'

/** Resolve a non-negative member count for a Telegram chat/channel/supergroup. */
export async function resolveTelegramMemberCount(
  client: TelegramClient,
  groupId: string,
): Promise<number | undefined> {
  const entity = await client.getEntity(groupId)

  if (entity instanceof Api.Channel) {
    const input = await client.getInputEntity(groupId)
    const full = await client.invoke(new Api.channels.GetFullChannel({ channel: input }))
    const count = full.fullChat && 'participantsCount' in full.fullChat
      ? Number(full.fullChat.participantsCount ?? NaN)
      : NaN
    if (Number.isFinite(count) && count >= 0) return count
  }

  if (entity instanceof Api.Chat) {
    const full = await client.invoke(
      new Api.messages.GetFullChat({ chatId: entity.id }),
    )
    const participants = full.fullChat && 'participants' in full.fullChat
      ? full.fullChat.participants
      : undefined
    if (participants && 'participants' in participants && Array.isArray(participants.participants)) {
      return participants.participants.length
    }
    if (typeof entity.participantsCount === 'number' && entity.participantsCount >= 0) {
      return entity.participantsCount
    }
  }

  if (
    entity &&
    typeof entity === 'object' &&
    'participantsCount' in entity &&
    typeof (entity as { participantsCount?: unknown }).participantsCount === 'number'
  ) {
    const count = Number((entity as { participantsCount: number }).participantsCount)
    if (Number.isFinite(count) && count >= 0) return count
  }

  return undefined
}

export function telegramEntityTitle(entity: unknown, fallback: string): string {
  if (!entity || typeof entity !== 'object') return fallback
  if ('title' in entity && typeof (entity as { title?: unknown }).title === 'string') {
    const title = (entity as { title: string }).title.trim()
    if (title) return title
  }
  return fallback
}

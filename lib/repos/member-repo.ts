import { getKv } from '@/lib/kv'
import { groupMemberSchema, type GroupMember } from '@/lib/schemas'
import { keys } from './keys'
import { parseStored } from './parse'

export async function getMember(id: string): Promise<GroupMember | null> {
  const raw = await getKv().get(keys.member(id))
  if (raw === null) return null
  return parseStored(groupMemberSchema, raw, 'member')
}

export async function getMemberByHandle(
  listenerId: string,
  handle: string,
): Promise<GroupMember | null> {
  const id = await getKv().get(keys.memberByHandle(listenerId, handle))
  if (typeof id !== 'string') return null
  return getMember(id)
}

export async function listMembers(listenerId: string): Promise<GroupMember[]> {
  const ids = await getKv().smembers(keys.listenerMembers(listenerId))
  if (ids.length === 0) return []
  const raws = await getKv().mget(ids.map((id) => keys.member(id)))
  const members: GroupMember[] = []
  for (const raw of raws) {
    if (raw === null || raw === undefined) continue
    members.push(parseStored(groupMemberSchema, raw, 'member'))
  }
  return members
}

export async function saveMember(member: GroupMember): Promise<GroupMember> {
  const next = groupMemberSchema.parse(member)
  const kv = getKv()
  await kv.set(keys.member(next.id), next)
  await kv.sadd(keys.listenerMembers(next.listenerId), next.id)
  await kv.set(keys.memberByHandle(next.listenerId, next.channelUserId), next.id)
  return next
}

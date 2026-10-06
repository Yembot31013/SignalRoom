import { AppError } from '@/lib/errors'
import { getKv } from '@/lib/kv'
import { leadSchema, type Lead } from '@/lib/schemas'
import { keys } from './keys'
import { parseStored } from './parse'

export async function getLead(id: string): Promise<Lead | null> {
  const raw = await getKv().get(keys.lead(id))
  if (raw === null) return null
  return parseStored(leadSchema, raw, 'lead')
}

export async function requireLead(id: string): Promise<Lead> {
  const lead = await getLead(id)
  if (!lead) throw new AppError('not_found', 'Lead not found')
  return lead
}

export async function listLeads(workspaceId: string): Promise<Lead[]> {
  const ids = await getKv().smembers(keys.workspaceLeads(workspaceId))
  const leads: Lead[] = []
  for (const id of ids) {
    const lead = await getLead(id)
    if (lead) leads.push(lead)
  }
  return leads.sort((a, b) => b.timestamp.localeCompare(a.timestamp))
}

export async function saveLead(lead: Lead): Promise<Lead> {
  const next = leadSchema.parse(lead)
  const kv = getKv()
  await kv.set(keys.lead(next.id), next)
  await kv.sadd(keys.workspaceLeads(next.workspaceId), next.id)
  const handle = next.phone.trim() || next.handle.trim()
  if (handle) {
    await kv.set(keys.leadByHandle(next.channel, handle), next.id)
  }
  return next
}

export async function getLeadByHandle(channel: Lead['channel'], handle: string): Promise<Lead | null> {
  const id = await getKv().get(keys.leadByHandle(channel, handle))
  if (typeof id !== 'string') return null
  return getLead(id)
}

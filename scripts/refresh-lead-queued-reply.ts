/**
 * One-shot: load .env.local and run refreshQueuedReplyOnInbound for a lead handle.
 * Usage: npx tsx scripts/refresh-lead-queued-reply.ts 2348125654989
 */
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

function loadEnvLocal() {
  const path = resolve(process.cwd(), '.env.local')
  const raw = readFileSync(path, 'utf8')
  for (const line of raw.split('\n')) {
    const trimmed = line.trim()
    if (!trimmed || trimmed.startsWith('#')) continue
    const eq = trimmed.indexOf('=')
    if (eq <= 0) continue
    const key = trimmed.slice(0, eq).trim()
    let value = trimmed.slice(eq + 1).trim()
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1)
    }
    if (!(key in process.env)) process.env[key] = value
  }
}

loadEnvLocal()

async function main() {
  const handle = (process.argv[2] || '').replace(/\D/g, '')
  if (!handle) {
    console.error('Usage: npx tsx scripts/refresh-lead-queued-reply.ts <phone>')
    process.exit(1)
  }

  const { resetEnvCache } = await import('../lib/env')
  resetEnvCache()

  const { getLeadByHandle, getLead, listWorkspaceSends } = await import('../lib/repos')
  const { refreshQueuedReplyOnInbound } = await import('../lib/leads/refresh-queued-reply')

  const lead = await getLeadByHandle('whatsapp', handle)
  if (!lead) {
    console.error(JSON.stringify({ ok: false, error: `No lead for whatsapp handle ${handle}` }))
    process.exit(2)
  }

  const beforeSends = (await listWorkspaceSends(lead.workspaceId)).filter(
    (row) =>
      row.leadId === lead.id &&
      row.purpose === 'manual' &&
      (row.status === 'queued' || row.status === 'deferred' || row.status === 'sending'),
  )

  console.log(
    JSON.stringify(
      {
        phase: 'before',
        leadId: lead.id,
        threadLabel: lead.threadLabel,
        inboxStatus: lead.inboxStatus,
        autoReplyDraft: lead.autoReply?.draft?.slice(0, 160) ?? null,
        autoReplyAt: lead.autoReply?.scheduledAt ?? null,
        pendingSends: beforeSends.map((row) => ({
          id: row.id,
          status: row.status,
          notBefore: row.notBefore,
          bodyPreview: row.body.slice(0, 160),
        })),
      },
      null,
      2,
    ),
  )

  const result = await refreshQueuedReplyOnInbound(lead.id)
  const after = await getLead(lead.id)
  const afterSends = after
    ? (await listWorkspaceSends(after.workspaceId)).filter((row) => row.leadId === after.id)
    : []

  console.log(
    JSON.stringify(
      {
        phase: 'after',
        result,
        threadLabel: after?.threadLabel,
        inboxStatus: after?.inboxStatus,
        autoReplyDraft: after?.autoReply?.draft?.slice(0, 220) ?? null,
        autoReplyAt: after?.autoReply?.scheduledAt ?? null,
        currentDraft: after?.currentDraft?.slice(0, 220) ?? null,
        sends: afterSends
          .filter((row) => row.purpose === 'manual')
          .slice(0, 5)
          .map((row) => ({
            id: row.id,
            status: row.status,
            notBefore: row.notBefore,
            bodyPreview: row.body.slice(0, 220),
            reason: row.reason,
          })),
      },
      null,
      2,
    ),
  )
}

main().catch((error) => {
  console.error(error)
  process.exit(1)
})

/**
 * One-shot: clear AI Mind & Insights for Telegram listeners.
 * Usage: node scripts/clear-mind-insights.mjs [listenerId]
 */
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { Redis } from '@upstash/redis'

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

const redis = Redis.fromEnv()
const onlyId = (process.argv[2] || '').trim()
const COOLDOWN_SEC = 30 * 60

function hasMindInsight(member) {
  return (
    member.inMind === true ||
    member.needsMindReview === true ||
    Boolean(member.proposedDraft) ||
    Boolean(member.outreachDirection) ||
    Boolean(member.mindThinking) ||
    Boolean(member.aiMindThought) ||
    Boolean(member.evidenceQuote) ||
    Boolean(member.signalRole) ||
    member.aiMindCategory === 'should-reach' ||
    member.status === 'high-intent' ||
    member.status === 'evaluating'
  )
}

function clearedMember(member) {
  const next = { ...member }
  next.inMind = false
  next.needsMindReview = false
  delete next.mindAddedAt
  delete next.aiMindUpdatedAt
  delete next.proposedDraft
  delete next.outreachDirection
  delete next.mindThinking
  delete next.evidenceQuote
  delete next.evidenceSnippets
  delete next.evidenceMessageCount
  delete next.behaviorPattern
  delete next.signalRole
  delete next.intentScore
  delete next.outboundScheduledAt
  next.aiMindThought = ''
  next.reasoning = ''
  if (member.status === 'reached-out' || member.inboxLeadId) {
    // keep
  } else if (member.status === 'excluded' || member.aiMindCategory === 'excluded') {
    next.status = 'excluded'
    next.aiMindCategory = 'excluded'
  } else {
    next.status = 'passive'
    next.aiMindCategory =
      member.aiMindCategory === 'already-reached' ? member.aiMindCategory : 'passive'
  }
  return next
}

async function listListenerIds() {
  if (onlyId) return [onlyId]
  const wsIds = (await redis.smembers('workspaces:all')) || []
  const ids = []
  for (const wsId of wsIds) {
    const listenerIds = (await redis.smembers(`workspace:${wsId}:listeners`)) || []
    ids.push(...listenerIds)
  }
  return [...new Set(ids)]
}

async function main() {
  console.log('Loading listeners…')
  const listenerIds = await listListenerIds()
  console.log(`Found ${listenerIds.length} listener id(s)`)

  let clearedCards = 0
  let clearedReview = 0
  let touchedListeners = 0

  for (const listenerId of listenerIds) {
    const listener = await redis.get(`listener:${listenerId}`)
    if (!listener || typeof listener !== 'object') continue
    if (listener.channel !== 'telegram' && !onlyId) continue

    const memberIds = (await redis.smembers(`listener:${listenerId}:members`)) || []
    console.log(
      `Scanning ${listener.name || listenerId} (${listener.channel}) — ${memberIds.length} members`,
    )

    let listenerCleared = 0
    const chunkSize = 40
    for (let i = 0; i < memberIds.length; i += chunkSize) {
      const slice = memberIds.slice(i, i + chunkSize)
      const keys = slice.map((id) => `member:${id}`)
      const rows = await redis.mget(...keys)
      for (let j = 0; j < slice.length; j += 1) {
        const member = rows[j]
        if (!member || typeof member !== 'object') continue
        if (!hasMindInsight(member)) continue
        const wasInMind = member.inMind === true
        const wasReview = member.needsMindReview === true
        const next = clearedMember(member)
        await redis.set(`member:${slice[j]}`, next)
        listenerCleared += 1
        if (wasInMind) clearedCards += 1
        if (wasReview) clearedReview += 1
      }
      if (i > 0 && i % 200 === 0) {
        console.log(`  …processed ${i}/${memberIds.length}`)
      }
    }

    await redis.set(`listener:${listenerId}:tg-auto-hunt-at`, '1', { ex: COOLDOWN_SEC })
    await redis.del(`listener:${listenerId}:tg-pending-live-eval`).catch(() => undefined)
    await redis.srem('queue:telegram:mind-pipeline', listenerId).catch(() => undefined)
    await redis.del(`listener:${listenerId}:hunt-job`).catch(() => undefined)

    if (listenerCleared > 0) {
      touchedListeners += 1
      console.log(`  Cleared ${listenerCleared} insight row(s)`)
    } else {
      console.log('  Nothing to clear')
    }
  }

  console.log(
    `Done. Removed ${clearedCards} Mind card(s), cleared ${clearedReview} review flag(s) across ${touchedListeners} listener(s). Auto-hunt paused ~30m.`,
  )
}

main().catch((error) => {
  console.error(error)
  process.exit(1)
})

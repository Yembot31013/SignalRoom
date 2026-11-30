#!/usr/bin/env node
/**
 * Local / self-host cron loop (no Vercel required).
 *
 * Hits the same routes Vercel schedules in vercel.json:
 *   /api/cron/sends             every ~2 min
 *   /api/cron/hunt              every ~2 min
 *   /api/cron/telegram-archive  every ~5 min
 *
 * Usage:
 *   pnpm dev          # terminal 1
 *   pnpm cron:dev     # terminal 2
 *
 * Env:
 *   APP_URL       base URL (default http://localhost:3000)
 *   CRON_SECRET   optional bearer; required if the server has CRON_SECRET set
 *   CRON_TICK_MS  loop sleep (default 60000)
 */

const APP_URL = (process.env.APP_URL || 'http://localhost:3000').replace(/\/$/, '')
const SECRET = process.env.CRON_SECRET?.trim() || ''
const TICK_MS = Number(process.env.CRON_TICK_MS || 60_000)

const JOBS = [
  { path: '/api/cron/sends', everyMs: 2 * 60_000, label: 'sends' },
  { path: '/api/cron/hunt', everyMs: 2 * 60_000, label: 'hunt' },
  { path: '/api/cron/telegram-archive', everyMs: 5 * 60_000, label: 'telegram-archive' },
]

/** @type {Record<string, number>} */
const lastRun = Object.fromEntries(JOBS.map((job) => [job.path, 0]))

function headers() {
  /** @type {Record<string, string>} */
  const out = { Accept: 'application/json' }
  if (SECRET) out.Authorization = `Bearer ${SECRET}`
  return out
}

async function runJob(job) {
  const url = `${APP_URL}${job.path}`
  const started = Date.now()
  try {
    const response = await fetch(url, { method: 'GET', headers: headers() })
    const body = await response.text()
    const snippet = body.slice(0, 180).replace(/\s+/g, ' ')
    console.log(
      `[cron-local] ${job.label} ${response.status} ${Date.now() - started}ms ${snippet}`,
    )
  } catch (error) {
    console.error(
      `[cron-local] ${job.label} failed:`,
      error instanceof Error ? error.message : error,
    )
  }
}

async function tick() {
  const now = Date.now()
  for (const job of JOBS) {
    if (now - lastRun[job.path] >= job.everyMs) {
      lastRun[job.path] = now
      await runJob(job)
    }
  }
}

console.log(
  `[cron-local] targeting ${APP_URL} every ${TICK_MS}ms (auth ${SECRET ? 'bearer' : 'none'})`,
)
await tick()
setInterval(() => {
  void tick()
}, TICK_MS)

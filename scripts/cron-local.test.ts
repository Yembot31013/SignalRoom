import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

describe('cron-local script', () => {
  it('schedules the same three Vercel cron paths', () => {
    const source = readFileSync(
      resolve(process.cwd(), 'scripts/cron-local.mjs'),
      'utf8',
    )
    expect(source).toContain('/api/cron/sends')
    expect(source).toContain('/api/cron/hunt')
    expect(source).toContain('/api/cron/telegram-archive')
    expect(source).toContain('Authorization')
    expect(source).toContain('CRON_SECRET')
  })
})

import { afterEach, describe, expect, it } from 'vitest'
import { parseEnv, resetEnvCache } from '@/lib/env'

describe('parseEnv', () => {
  afterEach(() => {
    resetEnvCache()
  })

  it('defaults to demo mode with cautious channel plans', () => {
    const env = parseEnv({
      NODE_ENV: 'test',
    })
    expect(env.APP_MODE).toBe('demo')
    expect(env.WASSENDER_PLAN).toBe('basic')
    expect(env.TELEGRAM_PLAN).toBe('cautious')
  })

  it('accepts Gemini and OpenAI keys without a gateway key', () => {
    const env = parseEnv({
      NODE_ENV: 'test',
      GEMINI_API_KEY: 'gemini-test',
      OPENAI_API_KEY: 'openai-test',
    })
    expect(env.GEMINI_API_KEY).toBe('gemini-test')
    expect(env.OPENAI_API_KEY).toBe('openai-test')
    expect('AI_GATEWAY_API_KEY' in env).toBe(false)
  })

  it('treats empty Telegram credentials as unset so onboarding can run without them', () => {
    const env = parseEnv({
      NODE_ENV: 'test',
      TELEGRAM_API_ID: '',
      TELEGRAM_API_HASH: '',
    })
    expect(env.TELEGRAM_API_ID).toBeUndefined()
    expect(env.TELEGRAM_API_HASH).toBeUndefined()
  })

  it('accepts plan overrides as numbers', () => {
    const env = parseEnv({
      NODE_ENV: 'test',
      WASSENDER_PLAN: 'pro',
      WASSENDER_MSGS_PER_MINUTE: '3',
      TELEGRAM_DM_MIN_GAP_MS: '120000',
    })
    expect(env.WASSENDER_PLAN).toBe('pro')
    expect(env.WASSENDER_MSGS_PER_MINUTE).toBe(3)
    expect(env.TELEGRAM_DM_MIN_GAP_MS).toBe(120000)
  })

  it('maps legacy Wasender plan names to official ones', () => {
    expect(parseEnv({ NODE_ENV: 'test', WASSENDER_PLAN: 'starter' }).WASSENDER_PLAN).toBe('basic')
    expect(parseEnv({ NODE_ENV: 'test', WASSENDER_PLAN: 'growth' }).WASSENDER_PLAN).toBe('pro')
  })

  it('accepts APP_URL as this app origin, not Wasender', () => {
    const env = parseEnv({
      NODE_ENV: 'test',
      APP_URL: 'https://signalroom.vercel.app',
    })
    expect(env.APP_URL).toBe('https://signalroom.vercel.app')
  })
})

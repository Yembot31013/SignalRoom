import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { resetEnvCache } from '@/lib/env'
import {
  pickConfiguredModelId,
  resolveWorkspaceModelId,
} from '@/lib/ai/provider'

describe('AI provider resolution', () => {
  beforeEach(() => {
    delete process.env.GOOGLE_GENERATIVE_AI_API_KEY
    delete process.env.GEMINI_API_KEY
    delete process.env.OPENAI_API_KEY
    delete process.env.ANTHROPIC_API_KEY
    resetEnvCache()
  })

  afterEach(() => {
    delete process.env.GOOGLE_GENERATIVE_AI_API_KEY
    delete process.env.GEMINI_API_KEY
    delete process.env.OPENAI_API_KEY
    delete process.env.ANTHROPIC_API_KEY
    resetEnvCache()
  })

  it('prefers Gemini Flash when Google key is set', () => {
    process.env.GOOGLE_GENERATIVE_AI_API_KEY = 'test-google'
    resetEnvCache()
    expect(pickConfiguredModelId()).toBe('gemini-2.5-flash')
  })

  it('falls back to Claude when only Anthropic is configured', () => {
    process.env.ANTHROPIC_API_KEY = 'test-anthropic'
    resetEnvCache()
    expect(pickConfiguredModelId()).toBe('claude-haiku-4-5')
  })

  it('prefers listener override, then workspace default', () => {
    process.env.GOOGLE_GENERATIVE_AI_API_KEY = 'test-google'
    process.env.ANTHROPIC_API_KEY = 'test-anthropic'
    resetEnvCache()
    expect(
      resolveWorkspaceModelId({
        workspace: { defaultModelId: 'gemini-2.5-pro' },
        listener: { modelId: 'claude-sonnet-4-5' },
      }),
    ).toBe('claude-sonnet-4-5')
    expect(
      resolveWorkspaceModelId({
        workspace: { defaultModelId: 'gemini-2.5-pro' },
        listener: null,
      }),
    ).toBe('gemini-2.5-pro')
  })

  it('rejects a chosen model whose provider key is missing', () => {
    process.env.GOOGLE_GENERATIVE_AI_API_KEY = 'test-google'
    resetEnvCache()
    expect(() =>
      resolveWorkspaceModelId({
        workspace: { defaultModelId: 'claude-sonnet-4-5' },
      }),
    ).toThrow(/ANTHROPIC_API_KEY/)
  })
})

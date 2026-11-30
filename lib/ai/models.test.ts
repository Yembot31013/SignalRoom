import { describe, expect, it } from 'vitest'
import {
  DEFAULT_MODEL_ID,
  modelsAvailable,
  requireAiModel,
} from '@/lib/ai/models'

describe('AI model registry', () => {
  it('keeps Gemini Flash as the recommended cheap default', () => {
    expect(DEFAULT_MODEL_ID).toBe('gemini-2.5-flash')
  })

  it('enables providers only when their keys are present', () => {
    const listed = modelsAvailable({
      google: true,
      openai: false,
      anthropic: false,
    })
    expect(listed.find((model) => model.id === 'gemini-2.5-flash')?.enabled).toBe(true)
    expect(listed.find((model) => model.id === 'gpt-4.1-mini')?.enabled).toBe(false)
    expect(listed.find((model) => model.id === 'claude-haiku-4-5')?.enabled).toBe(false)
  })

  it('enables Claude when Anthropic key is present', () => {
    const listed = modelsAvailable({
      google: false,
      openai: false,
      anthropic: true,
    })
    expect(listed.find((model) => model.id === 'claude-sonnet-4-5')?.enabled).toBe(true)
    expect(listed.find((model) => model.id === 'gemini-2.5-flash')?.enabled).toBe(false)
  })

  it('throws on unknown model ids', () => {
    expect(() => requireAiModel('not-a-model')).toThrow(/Unknown AI model/)
  })
})

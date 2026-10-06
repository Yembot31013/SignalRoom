import { afterEach, describe, expect, it } from 'vitest'
import { modelsAvailable, requireAiModel } from '@/lib/ai/models'

describe('AI model registry', () => {
  it('enables Gemini only when a Google key is present', () => {
    const listed = modelsAvailable({ google: true, openai: false })
    expect(listed.find((model) => model.id === 'gemini-2.5-flash')?.enabled).toBe(true)
    expect(listed.find((model) => model.id === 'gpt-4.1-mini')?.enabled).toBe(false)
  })

  it('throws on unknown model ids', () => {
    expect(() => requireAiModel('not-a-model')).toThrow(/Unknown AI model/)
  })
})

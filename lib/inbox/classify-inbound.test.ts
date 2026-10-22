import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('ai', () => ({
  generateText: vi.fn(),
  Output: { object: (options: unknown) => options },
}))

vi.mock('@/lib/ai/provider', () => ({
  hasAnyAiKey: vi.fn(() => true),
  pickConfiguredModelId: vi.fn(() => 'gemini-2.5-flash'),
  resolveLanguageModel: vi.fn(() => ({})),
}))

import { generateText } from 'ai'
import { hasAnyAiKey } from '@/lib/ai/provider'
import { classifyInboundReply } from '@/lib/inbox/classify-inbound'

describe('classifyInboundReply', () => {
  beforeEach(() => {
    vi.mocked(hasAnyAiKey).mockReturnValue(true)
    vi.mocked(generateText).mockReset()
  })

  it('uses the model label for a close-out that keywords miss', async () => {
    vi.mocked(generateText).mockResolvedValue({
      output: { label: 'not_interested' },
    } as never)

    await expect(
      classifyInboundReply({
        replyText: 'Close this out please',
        recentThread: 'agent: Still useful on your side, or should I close this out?',
      }),
    ).resolves.toBe('not_interested')
  })

  it('falls back to keywords when no model is configured', async () => {
    vi.mocked(hasAnyAiKey).mockReturnValue(false)
    await expect(classifyInboundReply({ replyText: 'Not interested, thanks.' })).resolves.toBe(
      'not_interested',
    )
    expect(generateText).not.toHaveBeenCalled()
  })
})

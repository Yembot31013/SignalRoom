import { generateText, Output } from 'ai'
import { z } from 'zod'
import { hasAnyAiKey, pickConfiguredModelId, resolveLanguageModel } from '@/lib/ai/provider'
import { classifyLeadReply, type ReplyClass } from '@/lib/inbox/classify-reply'

const labelSchema = z.object({
  label: z.enum([
    'hot',
    'interested',
    'not_interested',
    'out_of_office',
    'wrong_number',
    'neutral',
  ]),
})

/**
 * Model decides the inbox pill from the lead's latest line plus the recent thread.
 * Keywords run only when no model is configured or the call fails.
 */
export async function classifyInboundReply(input: {
  replyText: string
  recentThread?: string
}): Promise<ReplyClass> {
  const text = input.replyText.replace(/\s+/g, ' ').trim()
  if (!text) return 'neutral'
  const modelId = hasAnyAiKey() ? pickConfiguredModelId() : null
  if (!modelId) return classifyLeadReply(text)

  try {
    const { output } = await generateText({
      model: resolveLanguageModel(modelId),
      instructions: [
        'Classify the lead\'s LATEST message for a sales inbox. Return one label from the schema. Do not invent labels.',
        'Judge what they mean, not whether a keyword appears.',
        'not_interested: they want the conversation to stop — decline, pass, "close this out", "not now", "don\'t contact me", agreeing when we asked if we should close it.',
        'wrong_number: they are the wrong person or the number is wrong.',
        'out_of_office: they are away and this is not a decision on the offer.',
        'hot: they want details, pricing, a call, or a clear next step.',
        'interested: they are open but not asking for a next step yet.',
        'neutral: a short ack that does not accept or refuse (ok, thanks, got it). Our own offer to close the thread is not their decision.',
        'A polite close is not_interested even if an earlier message sounded interested.',
      ].join('\n'),
      prompt: [
        input.recentThread?.trim()
          ? `Recent thread (oldest → newest):\n${input.recentThread.trim().slice(0, 1200)}`
          : 'Recent thread: (none)',
        `Latest message from the lead:\n${text.slice(0, 500)}`,
      ].join('\n\n'),
      output: Output.object({ schema: labelSchema }),
    })
    return output?.label ?? classifyLeadReply(text)
  } catch (error) {
    console.error('Inbound label model failed; using keyword fallback', error)
    return classifyLeadReply(text)
  }
}

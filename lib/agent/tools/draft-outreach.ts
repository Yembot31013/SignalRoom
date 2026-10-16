import { generateText } from 'ai'
import { z } from 'zod'
import { hasAnyAiKey, pickConfiguredModelId, resolveLanguageModel } from '@/lib/ai/provider'
import {
  composeHeuristicOutreachDraft,
  outreachVoiceInstructions,
  type OutreachStage,
} from '@/lib/agent/outreach-voice'
import { lintOutreachDraft } from '@/lib/agent/safety-lint'
import { toChatPunctuation, usableSignalText } from '@/lib/agent/usable-signal-text'
import { projectBrief } from '@/lib/docs/brief'
import { getListener, getTargetingScope, getWorkspace } from '@/lib/repos'
import { defineTool } from './types'
import type { AgentToolContext } from './context'

const inputSchema = z.object({
  memberName: z.string().min(1),
  pain: z.string().min(1),
  signalQuote: z.string().max(280).optional(),
  stage: z.enum(['first', 'followup', 'reply']).default('first'),
  companyOrContext: z.string().max(200).optional(),
  role: z.string().max(120).optional(),
})

const outputSchema = z.object({
  draft: z.string(),
  blocked: z.boolean(),
  reasons: z.array(z.string()),
  stage: z.enum(['first', 'followup', 'reply']),
})

export function createDraftOutreachTool(ctx: AgentToolContext) {
  return defineTool({
    name: 'draftOutreach',
    label: 'Draft outreach',
    description:
      'Draft a natural WhatsApp/Telegram 1:1 message (first DM, quiet follow-up, or reply after interest). Never a group post. Uses project voice + booking timing.',
    inputSchema,
    outputSchema,
    ui: {
      label: 'Drafting a message',
      summary: (input) => {
        const parsed = inputSchema.safeParse(input)
        if (!parsed.success) return 'Drafting outreach'
        const stage = parsed.data.stage
        const label =
          stage === 'followup' ? 'Follow-up' : stage === 'reply' ? 'Reply draft' : 'First DM'
        return `${label} for ${parsed.data.memberName}`
      },
    },
    execute: async ({ memberName, pain, signalQuote, stage, companyOrContext, role }) => {
      const listener = await getListener(ctx.listenerId)
      const workspace = await getWorkspace(ctx.workspaceId)
      const targeting = listener?.targetingScopeId
        ? await getTargetingScope(listener.targetingScopeId)
        : null
      const channel = listener?.channel === 'telegram' ? 'telegram' : 'whatsapp'
      const bookingLink =
        targeting?.bookingLink?.trim() ||
        workspace?.docs.commercial.calendarLink.value?.trim() ||
        ''
      const offerLine =
        targeting?.offer?.trim() ||
        workspace?.docs.positioning.oneLiner.value?.trim() ||
        workspace?.docs.positioning.solution.value?.trim() ||
        ''
      const softAsset = workspace?.docs.voice.doSay.find((line) =>
        /checklist|one-pager|guide|template/i.test(line),
      )

      const cleanPain = usableSignalText(pain, 'your note')
      const cleanSignal = signalQuote ? usableSignalText(signalQuote, '') : undefined
      let draft = composeHeuristicOutreachDraft({
        memberName,
        pain: cleanPain,
        signalQuote: cleanSignal || undefined,
        company: companyOrContext,
        role,
        stage: stage as OutreachStage,
        offerLine,
        ...(softAsset ? { softAsset } : {}),
        ...(stage === 'reply' && bookingLink ? { bookingLink } : {}),
      })

      if (hasAnyAiKey() && pickConfiguredModelId() && workspace) {
        try {
          const modelId = pickConfiguredModelId()!
          const { text } = await generateText({
            model: resolveLanguageModel(modelId),
            instructions: [
              outreachVoiceInstructions(channel),
              'Return ONLY the message body the operator would send 1:1. No quotes, no markdown fences, no commentary.',
              'Ground on the brief. Do not invent customers, prices, or booking URLs.',
              'Quality bar: short, scannable, one varied soft CTA. Never stamp every draft with the same one-pager closer. No email prose.',
              stage === 'reply' && bookingLink
                ? `Booking link available (use only because stage=reply): ${bookingLink}`
                : 'Do not include a calendar/booking link in this draft.',
              stage === 'first'
                ? 'This is a FIRST DM after a real group signal. Hook from role/company/signal, one value line, soft CTA.'
                : stage === 'followup'
                  ? 'This is a FOLLOW-UP after quiet days with no reply. Re-anchor the pain; invite a yes or a clear no.'
                  : 'This is a REPLY after the lead showed interest. Share ideas/details first; booking only if natural.',
            ].join('\n'),
            prompt: [
              projectBrief(workspace.docs),
              targeting?.customerProblem
                ? `Listener problem focus: ${targeting.customerProblem}`
                : '',
              `Member: ${memberName}`,
              companyOrContext ? `Context: ${companyOrContext}` : '',
              role ? `Role: ${role}` : '',
              `Pain / angle: ${pain}`,
              signalQuote ? `Their signal: ${signalQuote}` : '',
              `Stage: ${stage}`,
            ]
              .filter(Boolean)
              .join('\n'),
          })
          const cleaned = toChatPunctuation(text.trim())
          if (cleaned.length >= 12 && cleaned.length <= 900) {
            draft = cleaned
          }
        } catch {
          // keep heuristic
        }
      }

      const lint = lintOutreachDraft(draft, 'direct')
      return {
        draft: lint.ok ? draft : '',
        blocked: !lint.ok,
        reasons: lint.ok ? [] : lint.flags.map((flag) => flag.reason),
        stage,
      }
    },
  })
}

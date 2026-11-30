import { generateText } from 'ai'
import { z } from 'zod'
import {
  hasAnyAiKey,
  resolveLanguageModel,
  resolveWorkspaceModelId,
} from '@/lib/ai/provider'
import {
  composeHeuristicOutreachDraft,
  outreachVoiceInstructions,
  type OutreachStage,
} from '@/lib/agent/outreach-voice'
import { lintOutreachDraft } from '@/lib/agent/safety-lint'
import { toChatPunctuation, usableSignalText } from '@/lib/agent/usable-signal-text'
import { projectBrief } from '@/lib/docs/brief'
import { replyWantsBookingLink } from '@/lib/inbox/composer-draft'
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
  /** Mind role (fleet | shipper | …) — injects role voice hints only when set. */
  signalRole: z.string().max(40).optional(),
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
    execute: async ({
      memberName,
      pain,
      signalQuote,
      stage,
      companyOrContext,
      role,
      signalRole,
    }) => {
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
      const signalRoleKey = (signalRole ?? '').toLowerCase()
      const fleetFirst = signalRoleKey === 'fleet' && stage === 'first'
      const shipper = signalRoleKey === 'shipper'
      const replyBlob = [cleanPain, cleanSignal].filter(Boolean).join('\n')
      const includeBooking = Boolean(
        stage === 'reply' && bookingLink && replyWantsBookingLink(replyBlob),
      )
      let draft = composeHeuristicOutreachDraft({
        memberName,
        pain: cleanPain,
        signalQuote: fleetFirst ? undefined : cleanSignal || undefined,
        company: companyOrContext,
        role,
        signalRole,
        stage: stage as OutreachStage,
        offerLine,
        includeBooking,
        ...(softAsset && !fleetFirst && !shipper ? { softAsset } : {}),
        ...(includeBooking && bookingLink ? { bookingLink } : {}),
      })

      if (hasAnyAiKey() && workspace) {
        try {
          const modelId = resolveWorkspaceModelId({ workspace, listener })
          const { text } = await generateText({
            model: resolveLanguageModel(modelId),
            instructions: [
              outreachVoiceInstructions(channel, {
                signalRole,
                docs: workspace.docs,
                stage: stage as OutreachStage,
              }),
              'Return ONLY the message body the operator would send 1:1. No quotes, no markdown fences, no commentary.',
              'Ground on the brief. Do not invent customers, prices, or booking URLs.',
              'Quality bar: short, scannable, one varied soft CTA. Never stamp every draft with the same one-pager closer. No email prose.',
              includeBooking
                ? `They clearly asked for a call/meeting — you MAY include this booking link once: ${bookingLink}`
                : bookingLink && stage === 'reply'
                  ? `Booking link exists but they have NOT clearly asked for a call/meeting yet — do NOT include ${bookingLink} or any calendar URL.`
                  : 'Do not include a calendar/booking link in this draft.',
              fleetFirst
                ? 'This is a FIRST DM to a fleet lead. Do not quote their group message. Confirm ops, one value line, soft yes/no.'
                : shipper
                  ? 'This lead is a shipper. Ask if they got a rider yet and, if yes, that person\'s number. Do not pitch the product, a video, or a one-pager.'
                  : stage === 'first'
                    ? 'This is a FIRST DM after a real group signal. Hook from role/company/signal, one value line, soft CTA.'
                    : stage === 'followup'
                      ? 'This is a FOLLOW-UP after quiet days with no reply. Re-anchor the pain; invite a yes or a clear no.'
                      : 'This is a REPLY after the lead showed interest. Share ideas/details first; booking only if they clearly asked for a call/meeting.',
            ].join('\n'),
            prompt: [
              projectBrief(workspace.docs),
              targeting?.customerProblem
                ? `Listener problem focus: ${targeting.customerProblem}`
                : '',
              `Member: ${memberName}`,
              companyOrContext ? `Context: ${companyOrContext}` : '',
              role ? `Role: ${role}` : '',
              signalRole ? `Mind signalRole: ${signalRole}` : '',
              `Pain / angle: ${pain}`,
              fleetFirst
                ? 'Their group signal: (omit from the DM — do not cite it)'
                : signalQuote
                  ? `Their signal: ${signalQuote}`
                  : '',
              `Stage: ${stage}`,
            ]
              .filter(Boolean)
              .join('\n'),
          })
          const cleaned = toChatPunctuation(text.trim())
          if (cleaned.length >= 12 && cleaned.length <= 450) {
            draft = cleaned
          }
        } catch {
          // keep heuristic
        }
      }

      if (!includeBooking && bookingLink) {
        draft = draft
          .split('\n')
          .filter(
            (line) =>
              !line.includes(bookingLink) && !/calendar\.app\.google|calendly\.com|cal\.com/i.test(line),
          )
          .join('\n')
          .trim()
      }

      const lint = lintOutreachDraft(draft, 'direct', {
        maxLength: 450,
        disallowCalendar: !includeBooking,
      })
      return {
        draft: lint.ok ? draft : '',
        blocked: !lint.ok,
        reasons: lint.ok ? [] : lint.flags.map((flag) => flag.reason),
        stage,
      }
    },
  })
}

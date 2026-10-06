import { z } from 'zod'
import { channelSchema, wizardStepSchema } from '@/lib/schemas'

export const wizardDraftSaveSchema = z.object({
  step: wizardStepSchema,
  channel: channelSchema.optional(),
  connectionId: z.string().min(1).optional(),
  groupId: z.string().min(1).optional(),
  groupName: z.string().min(1).optional(),
  targetingScopeId: z.string().min(1).optional(),
  inheritProjectTargeting: z.boolean(),
  firstMessage: z.string(),
  name: z.string(),
})

export const wizardDraftInputSchema = wizardDraftSaveSchema.superRefine((value, ctx) => {
    if (value.step !== 'channel' && !value.channel) {
      ctx.addIssue({ code: 'custom', message: 'Pick WhatsApp or Telegram first', path: ['channel'] })
    }
    if ((value.step === 'group' || value.step === 'targeting' || value.step === 'first-message' || value.step === 'review') && !value.groupId) {
      ctx.addIssue({ code: 'custom', message: 'Attach a group before continuing', path: ['groupId'] })
    }
    if (value.step === 'review') {
      if (value.name.trim().length < 2) {
        ctx.addIssue({ code: 'custom', message: 'Give this listener a name', path: ['name'] })
      }
      if (value.firstMessage.trim().length < 12) {
        ctx.addIssue({ code: 'custom', message: 'First message is too short', path: ['firstMessage'] })
      }
    }
  })

export type WizardDraftInput = z.infer<typeof wizardDraftInputSchema>

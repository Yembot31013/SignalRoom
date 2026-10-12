import { z } from 'zod'
import { channelSchema, wizardStepSchema } from '@/lib/schemas'

export const wizardDraftSaveSchema = z.object({
  step: wizardStepSchema,
  channel: channelSchema.optional(),
  connectionId: z.string().min(1).optional(),
  groupId: z.string().min(1).optional(),
  groupName: z.string().min(1).optional(),
  groupAvatarUrl: z.string().url().optional(),
  targetingScopeId: z.string().min(1).optional(),
  inheritProjectTargeting: z.boolean().default(true),
  purposePrompt: z.string().default(''),
  avoidAdmins: z.boolean().default(true),
  name: z.string(),
})

export const wizardDraftInputSchema = wizardDraftSaveSchema.superRefine((value, ctx) => {
  if (value.step !== 'channel' && !value.channel) {
    ctx.addIssue({ code: 'custom', message: 'Pick WhatsApp or Telegram first', path: ['channel'] })
  }
  if ((value.step === 'group' || value.step === 'targeting' || value.step === 'review') && !value.groupId) {
    ctx.addIssue({ code: 'custom', message: 'Attach a group before continuing', path: ['groupId'] })
  }
  if (value.step === 'review' && value.name.trim().length < 2) {
    ctx.addIssue({ code: 'custom', message: 'Give this listener a name', path: ['name'] })
  }
})

export type WizardDraftInput = z.infer<typeof wizardDraftInputSchema>

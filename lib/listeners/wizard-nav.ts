import type { ConnectionStatus, WizardStep } from '@/lib/schemas'

export function stepAfterChannel(status: ConnectionStatus): WizardStep {
  return status === 'connected' ? 'group' : 'connect'
}

export function canAdvanceWizard(
  step: WizardStep,
  draft: {
    channel?: string
    groupId?: string
    purposePrompt?: string
  },
): boolean {
  if (step === 'channel') return Boolean(draft.channel)
  if (step === 'group') return Boolean(draft.groupId)
  if (step === 'targeting') return (draft.purposePrompt ?? '').trim().length >= 3
  return true
}

import type { ConnectionStatus, WizardStep } from '@/lib/schemas'

export function stepAfterChannel(status: ConnectionStatus): WizardStep {
  return status === 'connected' ? 'group' : 'connect'
}

export function canAdvanceWizard(step: WizardStep, draft: {
  channel?: string
  groupId?: string
  firstMessage: string
}): boolean {
  if (step === 'channel') return Boolean(draft.channel)
  if (step === 'group') return Boolean(draft.groupId)
  if (step === 'first-message') return draft.firstMessage.trim().length > 0
  return true
}

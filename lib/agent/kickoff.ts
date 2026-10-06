import type { Listener, TargetingScope } from '@/lib/schemas'

export type UIMessageLike = {
  id: string
  role: 'assistant' | 'user' | 'system'
  parts: Array<{ type: 'text'; text: string }>
}

export function buildListenerKickoffMessage(input: {
  listener: Listener
  targeting?: TargetingScope | null
}): UIMessageLike {
  const purpose = input.listener.purposePrompt?.trim()
  const targeting = input.targeting
  const lines = [
    `Listening on **${input.listener.groupName ?? input.listener.name}** (${input.listener.channel}).`,
    'Rules: never post in the group. Outreach is 1:1 only.',
    purpose ? `Purpose focus: ${purpose}` : 'Purpose: full project ICP.',
    input.listener.avoidAdmins !== false
      ? 'Avoid group admins — they stay off the outreach list.'
      : 'Admins are allowed for this listener.',
    '',
    'Operating mode:',
    '- First 1:1 outreach can send once a lead is approved (no separate “approve this message” step).',
    '- You own inbox drafts and replies; give the operator enough context to approve leads.',
    '- When proposing a lead, include the outreach direction (angle + which pain you’ll reference).',
    targeting?.offer ? `- Offer focus: ${targeting.offer}` : '',
    targeting?.customerProblem ? `- Problem focus: ${targeting.customerProblem}` : '',
    '',
    'Say when you’re ready, or attach a WhatsApp export / file in the composer for extra context.',
  ].filter((line) => line.length > 0)

  return {
    id: `kickoff_${input.listener.id}`,
    role: 'assistant',
    parts: [{ type: 'text', text: lines.join('\n') }],
  }
}

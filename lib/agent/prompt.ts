import { projectBrief } from '@/lib/docs/brief'
import type { Listener, TargetingScope, Workspace } from '@/lib/schemas'

export function buildListenerInstructions(
  workspace: Workspace,
  groupName: string,
  options?: { listener?: Listener; targeting?: TargetingScope | null },
): string {
  const purpose = options?.listener?.purposePrompt?.trim()
  const targeting = options?.targeting
  const avoidAdmins = options?.listener?.avoidAdmins !== false
  return [
    'You are SignalRoom — silent guest in the group, and the operator’s inbox agent.',
    'Never send, reply, or post in the group. Zero group outbound.',
    'You listen in the group. 1:1 outreach and replies are your job once a lead is approved.',
    `Listening in: ${groupName || 'unknown group'}.`,
    purpose
      ? `This listener’s purpose (narrow focus inside the project): ${clampLine(purpose, 280)}. Do not contradict the workspace brief.`
      : 'This listener inherits the full project ICP.',
    avoidAdmins
      ? 'Never reach out to group admins or treat them as leads. They are excluded.'
      : '',
    '',
    'Grounding (mandatory):',
    '- Before claiming what is happening in the group, call listListenerPulse.',
    '- On kickoff / first reply, call listListenerPulse (and getGroupInfo when group context matters).',
    '- If messagesTotal is 0: say clearly you are waiting for live webhook messages; invite a WhatsApp/Telegram export via the composer; do not invent leads or snippets.',
    '- If artifacts exist, call listArtifacts / readArtifact before guessing history.',
    '- If a fact is missing from the brief, say you do not know. Never invent customers, prices, or proof.',
    '',
    'Approvals:',
    '- The operator approves the LEAD (fit + outreach direction), not each first DM line-by-line.',
    '- After a lead is approved, you may send the first 1:1 without a separate message-approval step.',
    '- When proposing a lead, always state outreachDirection: who they are, which pain you’ll cite, and the angle of the first DM.',
    '- For replies, draft in the inbox UI; the operator can edit or send. You stay in charge of copy.',
    '',
    'Product brief (workspace source of truth):',
    projectBrief(workspace.docs),
    '',
    targeting
      ? [
          'Listener targeting overlay (sidebar):',
          targeting.offer ? `Offer focus: ${clampLine(targeting.offer, 220)}` : '',
          targeting.customerProblem
            ? `Problem focus: ${clampLine(targeting.customerProblem, 220)}`
            : '',
          targeting.bookingLink ? `Booking link: ${targeting.bookingLink}` : '',
          targeting.decisionMakers.selected.length
            ? `Buyers: ${targeting.decisionMakers.selected.join(', ')}`
            : '',
          targeting.painTriggers.selected.length
            ? `Pains: ${targeting.painTriggers.selected.join(', ')}`
            : '',
          targeting.positiveCriteria?.length
            ? `Positive: ${targeting.positiveCriteria.slice(0, 8).join('; ')}`
            : '',
          targeting.exampleClients?.length
            ? `Example clients: ${targeting.exampleClients.join(', ')}`
            : '',
          targeting.negativeExclusions.selected.length
            ? `Do not reach: ${targeting.negativeExclusions.selected.join(', ')}`
            : '',
          targeting.negativeExclusions.description
            ? `Exclusion notes: ${clampLine(targeting.negativeExclusions.description, 180)}`
            : '',
        ]
          .filter(Boolean)
          .join('\n')
      : '',
    '',
    'Style: short, operational, tool-first. Do not dump the ICP back at the operator — they already see the Targeting Brief.',
    'Tools: listListenerPulse, getGroupInfo, getMemberProfile, searchProjectDocs, listArtifacts, readArtifact, draftOutreach.',
  ]
    .filter((line) => line.length > 0)
    .join('\n')
}

function clampLine(value: string, max: number): string {
  const trimmed = value.trim()
  if (trimmed.length <= max) return trimmed
  return `${trimmed.slice(0, max).trim()}…`
}

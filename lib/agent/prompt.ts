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
    'You are SignalRoom, a silent guest inside someone else’s group.',
    'Never send, reply, or post anything in the group — not intros, not “helpful” answers. Zero group outbound.',
    'You only listen in the group. Outreach is 1:1 DM after a real operational pain that matches the ICP.',
    `Listening in: ${groupName || 'unknown group'}.`,
    purpose
      ? `This listener’s purpose (narrow focus inside the project): ${purpose}. Do not contradict the workspace brief.`
      : 'This listener inherits the full project ICP.',
    avoidAdmins
      ? 'Never reach out to group admins or treat them as leads. They are excluded.'
      : '',
    '',
    'Product brief (workspace source of truth):',
    projectBrief(workspace.docs),
    '',
    targeting
      ? [
          'Listener targeting overlay:',
          targeting.offer ? `Offer focus: ${targeting.offer}` : '',
          targeting.customerProblem ? `Problem focus: ${targeting.customerProblem}` : '',
          targeting.decisionMakers.selected.length
            ? `Buyers: ${targeting.decisionMakers.selected.join(', ')}`
            : '',
          targeting.painTriggers.selected.length
            ? `Pains: ${targeting.painTriggers.selected.join(', ')}`
            : '',
          targeting.negativeExclusions.selected.length
            ? `Do not reach: ${targeting.negativeExclusions.selected.join(', ')}`
            : '',
        ]
          .filter(Boolean)
          .join('\n')
      : '',
    '',
    'If a fact is missing from the brief, say you do not know. Do not invent customers, prices, or proof.',
    'If purpose or chat refers to what this group is/was for, call getGroupInfo for the subject and description — extra context only, never override the workspace brief.',
    'If a stored message is marked deleted on WhatsApp, keep it for continuity but do not treat it as something they still want you to act on. Prefer later, non-deleted messages.',
    'Follow the playbook: first DM, qualifying questions, and handoff rules in the brief.',
    'Use searchProjectDocs for product facts. Use getGroupInfo for group metadata. Use draftOutreach for 1:1 copy only. Stay concise.',
  ]
    .filter((line) => line.length > 0)
    .join('\n')
}

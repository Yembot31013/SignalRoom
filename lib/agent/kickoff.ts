import type { Listener, TargetingScope } from '@/lib/schemas'

export type UIMessageLike = {
  id: string
  role: 'assistant' | 'user' | 'system'
  parts: Array<{ type: 'text'; text: string }>
}

/** Operator brief seeded as a user message — the agent must answer with tools, not echo this. */
export function buildListenerKickoffMessage(input: {
  listener: Listener
  targeting?: TargetingScope | null
}): UIMessageLike {
  const purpose = shorten(input.listener.purposePrompt, 140)
  const offer = shorten(input.targeting?.offer, 120)
  const problem = shorten(input.targeting?.customerProblem, 120)

  const lines = [
    `You’re live on **${input.listener.groupName ?? input.listener.name}** (${input.listener.channel}).`,
    purpose ? `Listener purpose: ${purpose}` : 'Listener purpose: full project ICP from the Targeting Brief.',
    input.listener.avoidAdmins !== false
      ? 'Avoid group admins for outreach.'
      : 'Admins may be considered for this listener.',
    offer ? `Offer focus: ${offer}` : '',
    problem ? `Problem focus: ${problem}` : '',
    '',
    'Say a short hello as their listener pal, then CALL listListenerPulse (+ getGroupInfo if useful) before stating any counts.',
    'Report only numbers from that tool result (roster vs group size vs archiveMessageCount / today / week). Never invent or reuse guessed counts.',
    input.listener.channel === 'telegram'
      ? 'If archiveMessageCount is 0 on Telegram: say recent history is still coming in — use plain language only, no system or scheduling terms.'
      : 'If archiveMessageCount is 0 on WhatsApp: do not claim background history sync will fill it. Ask them to export the group chat as .txt and attach it with the paperclip. Use plain language only — no system or scheduling terms.',
    'If archiveMessageCount is > 0, never say the archive is empty.',
    'Talk like a sharp teammate — no internal system terms, tool names, or technical jargon.',
    'Do not paste the full ICP — the Targeting Brief sidebar already has it.',
    'Never post in the group. Outreach is 1:1 after lead approval.',
  ].filter((line) => line.length > 0)

  return {
    id: `kickoff_${input.listener.id}`,
    role: 'user',
    parts: [{ type: 'text', text: lines.join('\n') }],
  }
}

export function isKickoffUserMessage(message: {
  id?: string
  role?: string
}): boolean {
  return (
    message.role === 'user' &&
    typeof message.id === 'string' &&
    message.id.startsWith('kickoff_')
  )
}

function shorten(value: string | undefined, max: number): string | undefined {
  const trimmed = value?.trim()
  if (!trimmed) return undefined
  if (trimmed.length <= max) return trimmed
  return `${trimmed.slice(0, max).trim()}…`
}

function normDraft(value: string): string {
  return value
    .toLowerCase()
    .replace(/https?:\/\/\s*\S+/g, ' ')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

type ComposerLeadInput = {
  currentDraft?: string | null
  autoReply?: { draft?: string | null } | null
  messages?: Array<{
    sender: string
    text: string
    deletedAt?: string | null
  }> | null
}

/**
 * What the inbox composer should show for a lead.
 * Never echo a draft that was already delivered as the last agent outbound.
 */
export function composerDraftFromLead(lead: ComposerLeadInput): string {
  const fromServer = lead.autoReply?.draft?.trim() || lead.currentDraft?.trim() || ''
  if (!fromServer) return ''
  const lastAgent =
    [...(lead.messages ?? [])]
      .reverse()
      .find((row) => row.sender === 'agent' && row.text.trim() && !row.deletedAt)
      ?.text.trim() || ''
  if (lastAgent && normDraft(fromServer) === normDraft(lastAgent)) return ''
  return fromServer
}

/** Clear call / meeting intent — not a soft “yes we do deliveries” clarification. */
export function replyWantsBookingLink(replyText: string): boolean {
  const t = replyText.trim()
  if (!t) return false
  return /\b(book|booking|schedule|calendly|cal\.com|zoom|meet(ing)?|call me|let'?s (talk|chat|meet|hop on)|set up a (call|meeting|demo)|book a (call|slot|demo)|speak (with|to)|available for a (call|chat|demo)|want(s)? a demo)\b/i.test(
    t,
  )
}

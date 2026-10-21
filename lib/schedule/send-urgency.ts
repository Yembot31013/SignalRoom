import type { Lead } from '@/lib/schemas'

/** How soon a send should land inside the local WhatsApp/Telegram window. */
export type SendUrgency = 'immediate' | 'high' | 'normal' | 'low'

/**
 * Infer reply urgency from semantic label + latest inbound text.
 * Hot / buying signals → sooner; OOO / soft acks → later in the window.
 */
export function classifyReplyUrgency(
  lead: Pick<Lead, 'threadLabel' | 'flaggedAsHot' | 'messages' | 'preview'>,
): SendUrgency {
  if (lead.flaggedAsHot || lead.threadLabel === 'Hot' || lead.threadLabel === 'Demo Booked') {
    return 'immediate'
  }
  if (lead.threadLabel === 'Interested') return 'high'
  if (
    lead.threadLabel === 'Out of office' ||
    lead.threadLabel === 'Not interested' ||
    lead.threadLabel === 'Wrong number'
  ) {
    return 'low'
  }

  const lastLeadText =
    [...lead.messages]
      .reverse()
      .find((row) => row.sender === 'lead' && row.text.trim() && !row.deletedAt)?.text ||
    lead.preview ||
    ''
  const text = lastLeadText.toLowerCase()

  if (
    /call me|pricing|price|share more|tell me more|interested|send (the )?link|book|demo|when can|asap|urgent|today|now/i.test(
      text,
    )
  ) {
    return 'high'
  }
  if (/out of (the )?office|\booo\b|on leave|traveling|back on|next week/i.test(text)) {
    return 'low'
  }
  if (/^(ok|okay|thanks|thank you|cool|noted|alright|sure)\.?$/i.test(text.trim())) {
    return 'normal'
  }

  // Default replies: don't sit cold in the queue.
  return 'high'
}

/** Purpose-based default when no thread context (first DM / quiet follow-up). */
export function urgencyForPurpose(
  purpose: 'first-dm' | 'follow-up' | 'manual' | 'nudge',
): SendUrgency {
  if (purpose === 'follow-up' || purpose === 'nudge') return 'low'
  if (purpose === 'first-dm') return 'normal'
  return 'high'
}

import { firstName } from '@/lib/agent/outreach-voice'
import { listReadyProjectVideos } from '@/lib/docs/project-videos'
import { readConversation } from '@/lib/inbox/conversation-progress'
import { leadSignalRole, looksLikeShipperRequest } from '@/lib/leads/lead-signal-role'
import type { Lead, ProjectDocs } from '@/lib/schemas'

const HARD_NO =
  /\b(not interested|stop messaging|don'?t message|do not message|wrong number|no thanks|no thank you|unsubscribe)\b/i

/**
 * They already replied and we still have not put the file on the thread.
 * The next message attaches the pitch. Asking "want me to send it?" is another lap.
 */
export function replyShouldAttachPitch(lead: Lead, pitchReady: boolean): boolean {
  if (!pitchReady) return false
  if (leadSignalRole(lead) === 'requester' || looksLikeShipperRequest(lead)) return false
  if (lead.outreachPaused) return false
  const inbound = lead.messages.filter(
    (row) => row.sender === 'lead' && !row.deletedAt && row.text.trim(),
  )
  if (inbound.length === 0) return false
  const latest = inbound[inbound.length - 1]?.text ?? ''
  if (HARD_NO.test(latest)) return false
  const read = readConversation(lead.messages)
  if (read.kind === 'identity' || read.kind === 'stalled') return false
  const alreadySent = lead.messages.some(
    (row) =>
      !row.deletedAt &&
      (row.sender === 'agent' || row.sender === 'me') &&
      row.mediaKind === 'video' &&
      Boolean(row.mediaUrl),
  )
  return !alreadySent
}

/** A real video file is already on the thread. Another `[Video]` would send it again. */
export function videoAlreadyOnThread(lead: Lead): boolean {
  return lead.messages.some(
    (row) =>
      !row.deletedAt &&
      (row.sender === 'agent' || row.sender === 'me') &&
      row.mediaKind === 'video' &&
      Boolean(row.mediaUrl),
  )
}

/**
 * The clip has gone out and they spoke again. Next message answers them and
 * offers a session. It does not attach another video.
 */
export function replyShouldOfferSession(lead: Lead, bookingReady: boolean): boolean {
  if (!bookingReady) return false
  if (leadSignalRole(lead) === 'requester' || looksLikeShipperRequest(lead)) return false
  if (lead.outreachPaused) return false
  const video = [...lead.messages].reverse().find(
    (row) =>
      !row.deletedAt &&
      (row.sender === 'agent' || row.sender === 'me') &&
      row.mediaKind === 'video' &&
      Boolean(row.mediaUrl),
  )
  if (!video) return false
  const read = readConversation(lead.messages)
  if (read.kind !== 'open') return false
  const videoAt = Date.parse(video.time)
  if (Number.isNaN(videoAt)) return false
  const later = lead.messages.filter((row) => {
    if (row.sender !== 'lead' || row.deletedAt || !row.text.trim()) return false
    const at = Date.parse(row.time)
    return !Number.isNaN(at) && at > videoAt
  })
  const latest = later.at(-1)?.text ?? ''
  if (!latest || HARD_NO.test(latest)) return false
  return true
}

/** Description of the video file already on the thread, when Project docs have it. */
export function deliveredVideoDescription(
  lead: Lead,
  docs: ProjectDocs | null | undefined,
): string {
  if (!docs) return ''
  const sent = [...lead.messages].reverse().find(
    (row) =>
      !row.deletedAt &&
      (row.sender === 'agent' || row.sender === 'me') &&
      row.mediaKind === 'video' &&
      Boolean(row.mediaUrl),
  )
  if (!sent?.mediaUrl) return ''
  return (
    listReadyProjectVideos(docs).find((row) => row.url === sent.mediaUrl)?.description.trim() ?? ''
  )
}

/** The clip's own note says the full detail is not in the video. */
export function clipWithholdsDetails(description: string): boolean {
  return /\b(full details|reply\b[^.]{0,48}interested)\b/i.test(description)
}

/** Answer plus one session link. No second video. Ground the claim on the clip note. */
export function sessionReplyDraft(
  name: string,
  bookingLink: string,
  videoDescription = '',
): string {
  const first = firstName(name)
  const trimmed = name.trim()
  const whoName =
    /^(mr|mrs|ms|miss|dr)\.?$/i.test(first) && trimmed.length <= 24 ? trimmed : first
  const who = whoName === 'there' ? 'Hi,' : `${whoName},`
  const note = videoDescription.replace(/\s+/g, ' ').trim()
  if (clipWithholdsDetails(note)) {
    return `${who} that clip makes the case and leaves the full details open. If you want how it works on your side and your questions answered, book a session here: ${bookingLink}`
  }
  if (/\bhow (?:it|this) works\b/i.test(note)) {
    return `${who} that clip is the short version of how it works. If you want it on your setup and your questions answered, book a session here: ${bookingLink}`
  }
  return `${who} that clip makes the case. If you want how it works on your side and your questions answered, book a session here: ${bookingLink}`
}

const ANOTHER_VIDEO =
  /\[video\b|here(?:'|’)s a (?:quick |short )?video|quick video showing|i can send (?:you )?(?:a |the )?(?:short |quick )?video/i

/** Keep a real answer. Replace a second video offer with the session line. */
export function finalizeSessionReply(
  draft: string,
  name: string,
  bookingLink: string,
  videoDescription = '',
): string {
  const stripped = draft.replace(/^\[video(?::[^\]]+)?\]\s*/i, '').trim()
  if (!stripped || ANOTHER_VIDEO.test(draft) || ANOTHER_VIDEO.test(stripped)) {
    return sessionReplyDraft(name, bookingLink, videoDescription)
  }
  if (stripped.includes(bookingLink)) return stripped
  return `${stripped}\nBook a session here if you want that walked through and your questions answered: ${bookingLink}`
}

/** `[Video]` plus one caption. The send path attaches the file; the caption is the WhatsApp text. */
export function pitchDeliveryDraft(name: string): string {
  const first = firstName(name)
  const who = first === 'there' ? 'Here' : `${first},`
  return `[Video] ${who} this is the short one. About 90 seconds on how dispatch stays visible.`
}

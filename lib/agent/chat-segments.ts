export type ChatSegment =
  | { type: 'prose'; text: string }
  | { type: 'draft'; text: string; label: string }
  | { type: 'code'; text: string; lang?: string }

/**
 * Explicit draft fence langs only. Bare ``` / ```text stay as code —
 * models were stuffing status lines into empty fences.
 */
export const DRAFT_FENCE_LANGS = new Set(['draft', 'dm', 'message', 'whatsapp', 'sms'])

const FENCE = /^```([a-zA-Z0-9_-]*)\s*$/
const DOT_DELIM = /^\.{3,}$/
const DASH_DELIM = /^-{3,}$/
const TRIPLE_Q = /^("{3}|'{3})\s*$/
const TRIPLE_Q_OPEN = /^("{3}|'{3})\s*(.*)$/
/** Intro must lead the line — narrative “proposed draft for X” is not a draft card. */
const DRAFT_INTRO =
  /^(here'?s a draft|here is a draft|draft for them|i drafted (this|a|the)|first[- ]?dm draft|outreach draft)\b/i
const OPERATOR_ASK =
  /^(would you like|want me to|shall i|should i|let me know if|ready for you to|approve (it|&)|i can propose)/i

/**
 * True when text looks like a sendable 1:1 DM — not agent status / Mind narration.
 * Draft cards must never show operator review headers, lead ids, or markdown section titles.
 */
export function looksLikeSendableDraft(text: string): boolean {
  const t = text.trim()
  if (!t) return false
  if (/^\*{0,2}\s*Updating\s+mem_/i.test(t)) return false
  if (
    /\b(AI Mind|Mind thought|Mind note|storing (this|a) (crucial )?learning|doInstead)\b/i.test(t)
  ) {
    return false
  }
  if (/^(Alright[,.]?\s+I'?ve|I will now|My apologies|Finally[,.]?\s+I'?m)\b/i.test(t)) {
    return false
  }
  // Markdown section headers / review narration (e.g. "### Reviewing Follow-up for **234…**")
  if (/^#{1,6}\s/.test(t)) return false
  if (/\bReviewing\s+(Follow[- ]?up|scheduled|inbox|thread)\b/i.test(t)) return false
  // Internal ids / meta about the lead — never sendable chat copy
  if (/\blead_[a-z0-9]{6,}\b/i.test(t)) return false
  if (/\bmem_[a-z0-9]{6,}\b/i.test(t) && !/^(hi|hey|hello|saw your)\b/i.test(t)) {
    return false
  }
  // “Now, for '234…' … who is a shipper” style operator narration
  if (
    /\bwho is a\b/i.test(t) &&
    /\b(fleet|shipper|operator|referral)\b/i.test(t) &&
    !/^(hi|hey|hello|saw your)\b/i.test(t)
  ) {
    return false
  }
  if (
    /^Now,\s+for\b/i.test(t) &&
    !/^(hi|hey|hello|saw your)\b/i.test(t)
  ) {
    return false
  }
  return true
}

/**
 * Split assistant/user chat text into prose + draft/code cards.
 * Prefer ```dm fences (stable). Also accepts """ / ''' / ... / --- and
 * “Here’s a draft:” + following paragraphs — only when content looks sendable.
 */
export function splitChatSegments(raw: string): ChatSegment[] {
  const lines = raw.replace(/\r\n/g, '\n').split('\n')
  const segments: ChatSegment[] = []
  let prose: string[] = []
  let i = 0

  const flushProse = () => {
    const text = prose.join('\n').trim()
    prose = []
    if (text) segments.push({ type: 'prose', text })
  }

  const pushDraftOrProse = (text: string) => {
    const trimmed = text.trim()
    if (!trimmed) return
    if (looksLikeSendableDraft(trimmed)) {
      segments.push({ type: 'draft', text: trimmed, label: 'Draft message' })
    } else {
      segments.push({ type: 'prose', text: trimmed })
    }
  }

  while (i < lines.length) {
    const line = lines[i] ?? ''
    const trimmed = line.trim()

    const fence = trimmed.match(FENCE)
    if (fence) {
      flushProse()
      const lang = (fence[1] || '').toLowerCase()
      i += 1
      const body: string[] = []
      while (i < lines.length && !FENCE.test((lines[i] ?? '').trim())) {
        body.push(lines[i] ?? '')
        i += 1
      }
      if (i < lines.length) i += 1
      const text = body.join('\n').trim()
      if (text) {
        if (DRAFT_FENCE_LANGS.has(lang)) pushDraftOrProse(text)
        else segments.push({ type: 'code', text, lang: lang || undefined })
      }
      continue
    }

    const tripleOpen = trimmed.match(TRIPLE_Q_OPEN)
    if (tripleOpen && (TRIPLE_Q.test(trimmed) || tripleOpen[2] !== undefined)) {
      const quote = tripleOpen[1]!
      const sameLine = (tripleOpen[2] ?? '').trim()
      // Closing on the same line: """message"""
      if (sameLine.endsWith(quote) && sameLine.length > quote.length) {
        flushProse()
        pushDraftOrProse(sameLine.slice(0, -quote.length).trim())
        i += 1
        continue
      }
      if (TRIPLE_Q.test(trimmed) || sameLine.length >= 0) {
        flushProse()
        i += 1
        const body: string[] = []
        if (sameLine && !TRIPLE_Q.test(trimmed)) body.push(sameLine)
        while (i < lines.length) {
          const next = (lines[i] ?? '').trim()
          if (next === quote || next.endsWith(quote)) {
            if (next !== quote) {
              body.push(next.slice(0, -quote.length).trimEnd())
            }
            i += 1
            break
          }
          body.push(lines[i] ?? '')
          i += 1
        }
        pushDraftOrProse(body.join('\n'))
        continue
      }
    }

    if (DOT_DELIM.test(trimmed) || DASH_DELIM.test(trimmed)) {
      flushProse()
      i += 1
      const body: string[] = []
      while (
        i < lines.length &&
        !DOT_DELIM.test((lines[i] ?? '').trim()) &&
        !DASH_DELIM.test((lines[i] ?? '').trim()) &&
        !FENCE.test((lines[i] ?? '').trim()) &&
        !TRIPLE_Q.test((lines[i] ?? '').trim())
      ) {
        body.push(lines[i] ?? '')
        i += 1
      }
      if (
        i < lines.length &&
        (DOT_DELIM.test((lines[i] ?? '').trim()) ||
          DASH_DELIM.test((lines[i] ?? '').trim()) ||
          TRIPLE_Q.test((lines[i] ?? '').trim()))
      ) {
        i += 1
      }
      pushDraftOrProse(body.join('\n'))
      continue
    }

    // “Here's a draft for them:” then plain paragraphs (common model slip).
    // If the next block is an explicit fence/delimiter, keep the intro as prose
    // and let the delimiter handler own the draft (more stable).
    if (DRAFT_INTRO.test(trimmed)) {
      let look = i + 1
      while (look < lines.length && !(lines[look] ?? '').trim()) look += 1
      const ahead = (lines[look] ?? '').trim()
      const explicitNext =
        FENCE.test(ahead) ||
        DOT_DELIM.test(ahead) ||
        DASH_DELIM.test(ahead) ||
        TRIPLE_Q.test(ahead) ||
        /^("{3}|'{3})/.test(ahead)
      if (!explicitNext) {
        flushProse()
        i += 1
        while (i < lines.length && !(lines[i] ?? '').trim()) i += 1
        const body: string[] = []
        while (i < lines.length) {
          const next = (lines[i] ?? '').trim()
          if (
            FENCE.test(next) ||
            DOT_DELIM.test(next) ||
            DASH_DELIM.test(next) ||
            TRIPLE_Q.test(next) ||
            OPERATOR_ASK.test(next)
          ) {
            break
          }
          body.push(lines[i] ?? '')
          i += 1
        }
        while (body.length > 0 && !body[body.length - 1]?.trim()) body.pop()
        pushDraftOrProse(body.join('\n'))
        continue
      }
    }

    prose.push(line)
    i += 1
  }

  flushProse()
  return segments.length > 0 ? segments : [{ type: 'prose', text: raw.trim() }]
}
